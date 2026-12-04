import type { LevelTheme } from '../game/levelTheme'

// ธีมของหอเชิดชูเกียรติ — หินอ่อนสว่าง ตรงข้ามกับดันเจี้ยนทุกด่าน
//
// ด่านทุกด่านมืดโดยตั้งใจ: มองเห็นได้เท่าที่ตะเกียงส่องถึง (ดู GameScene) แต่
// หอเกียรติยศมีหน้าที่ให้ "อ่านป้าย" ห้องที่ต้องเดินเอาตะเกียงไปส่องทีละป้ายคือ
// ห้องที่ไม่มีใครเดินจนครบ ที่นี่จึงสว่างทั้งห้อง หมอกถูกดันออกไปไกลให้เห็น
// สุดห้อง และฝุ่นที่ลอยอยู่เป็นละอองทองแทนที่จะเป็นวิญญาณ
export const HALL_THEME: LevelTheme = {
  id: 'hall-of-fame',
  floor: {
    style: 'slab',
    // แผ่นใหญ่กว่าดันเจี้ยน (2 หน่วยต่อแผ่น) ห้องโถงจะได้ดูเป็นห้องโถง
    // ไม่ใช่ทางเดินที่ถูกขยาย
    tile: 2,
    base: '#2b2418',
    slabA: '#d8cdb4',
    slabB: '#c9bda1',
    grout: 'rgba(90, 72, 40, 0.35)',
    crack: 'rgba(120, 100, 60, 0.18)',
    speckle: '201, 162, 74',
    speckleChance: 0.3,
  },
  wall: {
    style: 'brick',
    tileU: 2,
    tileV: 1.6,
    mortar: '#6b5a39',
    brickA: '#b9a87f',
    brickB: '#ad9c73',
    rows: 6,
    cols: 4,
    speckle: '240, 200, 90',
    speckleChance: 0.16,
    glow: { color: '#f0c85a', style: 'rune', chance: 0.06, intensity: 0.5 },
  },
  // ไกลกว่าทุกด่านมาก: ยืนกลางห้องโถงใหญ่แล้วต้องเห็นป้ายฝั่งตรงข้ามได้
  // ค่า near ยังต้องพ้นระยะกล้อง (~18 หน่วย) เหมือนเดิม
  fog: { color: '#1a1206', near: 55, far: 130 },
  ambient: { color: '#fff2d4', intensity: 0.85 },
  motes: {
    color: '#f0c85a',
    count: 90,
    size: 2.5,
    speed: 0.12,
    opacity: 0.3,
    scale: [84, 6, 64],
  },
}
