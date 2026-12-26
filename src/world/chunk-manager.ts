import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { WORLD_DATA } from '../data/game-data';

export const CHUNK_SIZE_METERS = 64;
export const ACTIVE_CHUNK_RADIUS = 1; // 3x3 = 9 chunk quanh người chơi

export interface ChunkCoord {
  readonly cx: number;
  readonly cz: number;
}

export interface BuiltChunkHandle {
  readonly key: string;
  readonly cx: number;
  readonly cz: number;
  readonly group: THREE.Group;
  readonly colliders: RAPIER.Collider[];
  dispose(world: RAPIER.World): void;
}

export type ChunkBuilderFn = (
  cx: number,
  cz: number,
  rapier: typeof RAPIER,
  world: RAPIER.World,
  enableShadows: boolean
) => BuiltChunkHandle | null;

export function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export function worldToChunkCoord(x: number, z: number): ChunkCoord {
  return {
    cx: Math.floor(x / CHUNK_SIZE_METERS),
    cz: Math.floor(z / CHUNK_SIZE_METERS)
  };
}

export function getRegionNameAt(x: number, z: number): string {
  for (const r of WORLD_DATA.regions) {
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
      return r.name;
    }
  }
  return z < -100 ? 'Rừng Ngọc Bích' : 'Thành phố Tân Cảng';
}

export function getDesiredChunkCoords(
  centerCx: number,
  centerCz: number,
  radius: number = ACTIVE_CHUNK_RADIUS
): ChunkCoord[] {
  const coords: ChunkCoord[] = [];
  for (let dx = -radius; dx <= radius; dx += 1) {
    for (let dz = -radius; dz <= radius; dz += 1) {
      coords.push({ cx: centerCx + dx, cz: centerCz + dz });
    }
  }
  return coords;
}

export interface ChunkManagerStats {
  readonly loadedCount: number;
  readonly totalLoadedEver: number;
  readonly totalDisposedEver: number;
}

/**
 * Hệ thống tải/giải phóng bản đồ theo từng ô (Chunk 64x64m).
 * Tải tối đa 1 chunk mỗi khung hình để tránh khựng hình khi di chuyển qua vùng mới,
 * và giải phóng hoàn toàn geometry/material/collider của các chunk đi xa.
 */
export class ChunkManager {
  public readonly root = new THREE.Group();

  private readonly loaded = new Map<string, BuiltChunkHandle>();
  private readonly rapier: typeof RAPIER;
  private readonly world: RAPIER.World;
  private readonly builder: ChunkBuilderFn;
  private enableShadows: boolean;

  private totalLoadedEver = 0;
  private totalDisposedEver = 0;

  public constructor(
    rapier: typeof RAPIER,
    world: RAPIER.World,
    builder: ChunkBuilderFn,
    enableShadows: boolean
  ) {
    this.root.name = 'ChunkStreamRoot';
    this.rapier = rapier;
    this.world = world;
    this.builder = builder;
    this.enableShadows = enableShadows;
  }

  public setEnableShadows(enabled: boolean): void {
    this.enableShadows = enabled;
  }

  public update(playerX: number, playerZ: number, immediateAll = false): void {
    const center = worldToChunkCoord(playerX, playerZ);
    const desired = getDesiredChunkCoords(center.cx, center.cz, ACTIVE_CHUNK_RADIUS);
    const desiredKeys = new Set(desired.map((c) => chunkKey(c.cx, c.cz)));

    // 1. Giải phóng ngay các chunk đã nằm ngoài vùng hoạt động
    for (const [key, handle] of this.loaded.entries()) {
      if (!desiredKeys.has(key)) {
        this.root.remove(handle.group);
        handle.dispose(this.world);
        this.loaded.delete(key);
        this.totalDisposedEver += 1;
      }
    }

    // 2. Nạp chunk mới (tối đa 1 chunk/khung hình trừ khi dịch chuyển tức thì)
    let builtThisFrame = 0;
    for (const coord of desired) {
      const key = chunkKey(coord.cx, coord.cz);
      if (this.loaded.has(key)) continue;

      const handle = this.builder(
        coord.cx,
        coord.cz,
        this.rapier,
        this.world,
        this.enableShadows
      );
      if (handle) {
        this.loaded.set(key, handle);
        this.root.add(handle.group);
        this.totalLoadedEver += 1;
        builtThisFrame += 1;
        if (!immediateAll && builtThisFrame >= 1) {
          break;
        }
      }
    }
  }

  public getStats(): ChunkManagerStats {
    return {
      loadedCount: this.loaded.size,
      totalLoadedEver: this.totalLoadedEver,
      totalDisposedEver: this.totalDisposedEver
    };
  }

  public disposeAll(): void {
    for (const handle of this.loaded.values()) {
      this.root.remove(handle.group);
      handle.dispose(this.world);
      this.totalDisposedEver += 1;
    }
    this.loaded.clear();
  }
}
