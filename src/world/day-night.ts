import * as THREE from 'three';

export const DAY_CYCLE_DURATION_SEC = 240; // 4 phút = 1 ngày đêm

const COLOR_NIGHT = new THREE.Color(0x0f172a);
const COLOR_DAWN = new THREE.Color(0xfb923c);
const COLOR_DAY = new THREE.Color(0x7dd3fc);
const COLOR_DUSK = new THREE.Color(0x7c3aed);
const WORK_SKY = new THREE.Color();

export interface DayNightInfo {
  readonly timeOfDay: number;
  readonly isNight: boolean;
  readonly clockLabel: string;
}

export function formatDayNightClock(timeOfDay: number): DayNightInfo {
  const norm = ((timeOfDay % 1) + 1) % 1;
  const totalMinutes = Math.floor(norm * 24 * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  const isNight = norm < 0.24 || norm >= 0.78;
  const period = isNight ? 'Đêm' : norm < 0.35 ? 'Bình minh' : norm > 0.68 ? 'Hoàng hôn' : 'Ngày';
  const hhStr = hh < 10 ? `0${hh}` : `${hh}`;
  const mmStr = mm < 10 ? `0${mm}` : `${mm}`;
  return {
    timeOfDay: norm,
    isNight,
    clockLabel: `${period} • ${hhStr}:${mmStr}`
  };
}

/**
 * Cập nhật ánh sáng Mặt Trời, Bầu Trời và Sương Mù theo chu kỳ Ngày / Đêm.
 */
export class DayNightCycle {
  private timeOfDay: number;

  public constructor(initialTimeOfDay = 0.36) {
    this.timeOfDay = ((initialTimeOfDay % 1) + 1) % 1;
  }

  public getTimeOfDay(): number {
    return this.timeOfDay;
  }

  public update(
    dt: number,
    scene: THREE.Scene,
    fog: THREE.Fog,
    hemiLight: THREE.HemisphereLight,
    sunLight: THREE.DirectionalLight
  ): DayNightInfo {
    this.timeOfDay = (this.timeOfDay + dt / DAY_CYCLE_DURATION_SEC) % 1;
    const t = this.timeOfDay;

    if (t < 0.22) {
      WORK_SKY.copy(COLOR_NIGHT);
    } else if (t < 0.32) {
      WORK_SKY.copy(COLOR_NIGHT).lerp(COLOR_DAWN, (t - 0.22) / 0.1);
    } else if (t < 0.4) {
      WORK_SKY.copy(COLOR_DAWN).lerp(COLOR_DAY, (t - 0.32) / 0.08);
    } else if (t < 0.68) {
      WORK_SKY.copy(COLOR_DAY);
    } else if (t < 0.76) {
      WORK_SKY.copy(COLOR_DAY).lerp(COLOR_DUSK, (t - 0.68) / 0.08);
    } else if (t < 0.84) {
      WORK_SKY.copy(COLOR_DUSK).lerp(COLOR_NIGHT, (t - 0.76) / 0.08);
    } else {
      WORK_SKY.copy(COLOR_NIGHT);
    }

    (scene.background as THREE.Color).copy(WORK_SKY);
    fog.color.copy(WORK_SKY);

    const sunAngle = (t - 0.25) * Math.PI * 2;
    const sunElev = Math.sin(sunAngle);
    const daylight = Math.max(0, Math.min(1, sunElev * 1.4 + 0.15));

    hemiLight.intensity = 0.42 + daylight * 0.68;
    sunLight.intensity = 0.22 + daylight * 1.15;

    return formatDayNightClock(t);
  }
}
