export interface SpatialTarget {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly alive: boolean;
}

/**
 * Bộ quản lý hồi chiêu cho toàn bộ kỹ năng, né và lướt trên không.
 */
export class CooldownTracker {
  private readonly remaining = new Map<string, number>();

  public start(key: string, durationSec: number): void {
    this.remaining.set(key, Math.max(0, durationSec));
  }

  public tick(dtSec: number): void {
    if (dtSec <= 0) return;
    for (const [key, val] of this.remaining.entries()) {
      const next = val - dtSec;
      if (next <= 0) {
        this.remaining.delete(key);
      } else {
        this.remaining.set(key, next);
      }
    }
  }

  public getRemaining(key: string): number {
    return this.remaining.get(key) ?? 0;
  }

  public isReady(key: string): boolean {
    return this.getRemaining(key) <= 0;
  }

  public clearAll(): void {
    this.remaining.clear();
  }
}

/**
 * Kiểm tra xem kỹ năng có đủ điều kiện kích hoạt (hết hồi chiêu & đủ năng lượng) không.
 */
export function canActivateAbility(
  cooldownRemaining: number,
  currentEnergy: number,
  energyCost: number
): boolean {
  return cooldownRemaining <= 0.0001 && currentEnergy >= energyCost;
}

/**
 * Tính sát thương thực tế theo cấp độ và bậc nâng cấp Uy Lực của anh hùng.
 */
export function computeHeroDamage(
  baseDamage: number,
  heroLevel: number,
  powerRank = 0
): number {
  const safeLevel = Math.max(1, heroLevel);
  const levelMult = 1 + (safeLevel - 1) * 0.08;
  const powerMult = 1 + Math.max(0, powerRank) * 0.1;
  return Math.max(1, Math.round(baseDamage * levelMult * powerMult));
}

/**
 * Tìm các mục tiêu nằm trong hình quạt phía trước nhân vật (đánh thường / chém).
 */
export function findTargetsInArc<T extends SpatialTarget>(
  originX: number,
  originZ: number,
  facingYaw: number,
  range: number,
  arcDeg: number,
  targets: readonly T[]
): T[] {
  const fwdX = Math.sin(facingYaw);
  const fwdZ = Math.cos(facingYaw);
  const minDot = Math.cos(((arcDeg * 0.5) * Math.PI) / 180);
  const rangeSq = range * range;
  const hits: T[] = [];

  for (const t of targets) {
    if (!t.alive) continue;
    const dx = t.x - originX;
    const dz = t.z - originZ;
    const distSq = dx * dx + dz * dz;
    if (distSq > rangeSq) continue;
    if (distSq < 0.36) {
      hits.push(t);
      continue;
    }
    const dist = Math.sqrt(distSq);
    const dot = (dx * fwdX + dz * fwdZ) / dist;
    if (dot >= minDot) {
      hits.push(t);
    }
  }
  return hits;
}

/**
 * Chọn chuỗi mục tiêu cho skill Xích Sét: ưu tiên mục tiêu đang khóa hoặc gần nhất,
 * sau đó nhảy lan sang tối đa (maxTargets - 1) mục tiêu lân cận chưa trúng.
 */
export function selectChainLightningTargets<T extends SpatialTarget>(
  originX: number,
  originZ: number,
  castRange: number,
  chainRadius: number,
  maxTargets: number,
  targets: readonly T[],
  lockedTargetId: string | null
): T[] {
  const aliveTargets = targets.filter((t) => t.alive);
  if (aliveTargets.length === 0 || maxTargets <= 0) {
    return [];
  }

  let first: T | null = null;
  if (lockedTargetId !== null) {
    const locked = aliveTargets.find((t) => t.id === lockedTargetId);
    if (locked && Math.hypot(locked.x - originX, locked.z - originZ) <= castRange * 1.15) {
      first = locked;
    }
  }

  if (!first) {
    let bestDist = castRange;
    for (const t of aliveTargets) {
      const d = Math.hypot(t.x - originX, t.z - originZ);
      if (d <= bestDist) {
        bestDist = d;
        first = t;
      }
    }
  }

  if (!first) {
    return [];
  }

  const chain: T[] = [first];
  const visited = new Set<string>([first.id]);
  let current = first;

  while (chain.length < maxTargets) {
    let nextBest: T | null = null;
    let nextBestDist = chainRadius;
    for (const cand of aliveTargets) {
      if (visited.has(cand.id)) continue;
      const d = Math.hypot(cand.x - current.x, cand.z - current.z);
      if (d <= nextBestDist) {
        nextBestDist = d;
        nextBest = cand;
      }
    }
    if (!nextBest) break;
    chain.push(nextBest);
    visited.add(nextBest.id);
    current = nextBest;
  }

  return chain;
}
