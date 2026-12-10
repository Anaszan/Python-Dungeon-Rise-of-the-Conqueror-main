import { describe, expect, it } from 'vitest'
import {
  BACKDROP_COLLIDERS,
  DECORATION_COLLIDERS,
  EXHIBIT_SLOTS,
  HALL_DECORATIONS,
  HALL_REGIONS,
  HALL_ROOMS,
  HALL_SPAWN,
  HALL_WALLS,
  exhibitColliders,
  roomAt,
} from './hallLayout'
import { canStandAt, isWalkable } from '../game/dungeon'
import { findPath } from '../game/pathfind'

// ผังของหอเกียรติยศพังแบบเงียบ ๆ ได้ง่ายกว่าด่านปกติ เพราะไม่มีมอนสเตอร์มาคอย
// ฟ้องว่าเดินไปไม่ถึง ห้องที่ถูกปิดตายเพราะคำนวณประตูพลาดไปครึ่งหน่วยจะดูเหมือน
// ห้องปกติทุกอย่าง จนกว่าจะมีคนเดินไปชนเอง — เทสชุดนี้คือคนที่เดินไปชนแทน

const [spawnX, , spawnZ] = HALL_SPAWN
// ผู้เข้าชมเดินชนฐานรูปปั้นและตู้หนังสือได้เหมือนเดินชนกำแพง ทุกการทดสอบเรื่อง
// การเดินจึงต้องนับทั้งสองอย่างไปด้วย ไม่งั้นจะได้คำตอบของหอที่ว่างเปล่า —
// และกรณีที่แย่ที่สุด (ป้ายทุกช่องมีคน) คือกรณีที่ต้องผ่าน
const FULL = [
  ...HALL_WALLS,
  ...exhibitColliders(EXHIBIT_SLOTS.length),
  ...DECORATION_COLLIDERS,
  ...BACKDROP_COLLIDERS,
]

describe('ผังหอเชิดชูเกียรติ', () => {
  it('ให้ผู้เข้าชมยืนที่จุดเริ่มต้นได้', () => {
    expect(canStandAt(spawnX, spawnZ, HALL_REGIONS, FULL)).toBe(true)
  })

  it('เดินจากจุดเริ่มต้นไปถึงได้ทุกห้อง', () => {
    // นี่คือเทสที่สำคัญที่สุดในไฟล์: ประตูทุกบานต้องเปิดจริง ทางเชื่อมทุกเส้นต้อง
    // ต่อกับห้องทั้งสองฝั่งจริง และต้องไม่มีฐานรูปปั้นอันไหนไปยืนขวางทางเดิน
    for (const room of HALL_ROOMS) {
      const cx = (room.rect.xMin + room.rect.xMax) / 2
      const cz = (room.rect.zMin + room.rect.zMax) / 2
      const route = findPath(spawnX, spawnZ, cx, cz, HALL_REGIONS, FULL)
      expect(route, `เดินไป ${room.name} ไม่ถึง`).not.toBeNull()
    }
  })

  it('เดินข้ามหอจากมุมหนึ่งไปมุมตรงข้ามได้', () => {
    // ทางที่ยาวที่สุดในหอ และเป็นทางที่ต้องเลาะหน้าฐานรูปปั้นที่เรียงอยู่ตลอดผนัง
    const hall = HALL_ROOMS[0].rect
    expect(
      findPath(hall.xMin + 3, hall.zMax - 3, hall.xMax - 3, hall.zMin + 3, HALL_REGIONS, FULL),
    ).not.toBeNull()
  })

  it('ไม่วางของตกแต่งทับฐานรูปปั้นหรือจมกำแพง', () => {
    for (const deco of HALL_DECORATIONS) {
      const [x, , z] = deco.position
      expect(isWalkable(x, z, HALL_REGIONS), `${deco.kind} ที่ (${x}, ${z}) อยู่นอกพื้นห้อง`).toBe(true)
      for (const slot of EXHIBIT_SLOTS) {
        const dx = slot.position[0] - x
        const dz = slot.position[1] - z
        expect(
          Math.hypot(dx, dz),
          `${deco.kind} ที่ (${x}, ${z}) ทับช่องจัดแสดง`,
        ).toBeGreaterThan(1.6)
      }
    }
  })

  it('ไม่วางช่องจัดแสดงไว้นอกพื้นหรือในกำแพง', () => {
    for (const [i, slot] of EXHIBIT_SLOTS.entries()) {
      const [x, z] = slot.position
      expect(isWalkable(x, z, HALL_REGIONS), `ช่องที่ ${i} อยู่นอกพื้นห้อง`).toBe(true)
      // ฐานไม่ควรจมอยู่ในกำแพง: เทียบกับกำแพงอย่างเดียว ไม่รวมฐานอื่น
      expect(canStandAt(x, z, HALL_REGIONS, HALL_WALLS), `ช่องที่ ${i} ชนกำแพง`).toBe(true)
    }
  })

  it('ยังเดินเข้าไปดูป้ายได้ทุกอัน แม้ฐานจะกันทางอยู่', () => {
    // ยืนห่างจากฐานออกมาหนึ่งก้าวในทิศที่ป้ายหันหน้าไป — ถ้าจุดนั้นเดินไปไม่ถึง
    // ป้ายอันนั้นก็เป็นป้ายที่ไม่มีใครได้อ่าน
    for (const [i, slot] of EXHIBIT_SLOTS.entries()) {
      const [x, z] = slot.position
      const viewX = x + Math.sin(slot.rotationY) * 2
      const viewZ = z + Math.cos(slot.rotationY) * 2
      expect(canStandAt(viewX, viewZ, HALL_REGIONS, FULL), `ยืนดูช่องที่ ${i} ไม่ได้`).toBe(true)
      expect(findPath(spawnX, spawnZ, viewX, viewZ, HALL_REGIONS, FULL), `เดินไปดูช่องที่ ${i} ไม่ถึง`).not.toBeNull()
    }
  })

  it('มีช่องจัดแสดงพอสำหรับหอที่โตขึ้นเรื่อย ๆ', () => {
    expect(EXHIBIT_SLOTS.length).toBeGreaterThanOrEqual(16)
  })

  it('กระจายช่องไปทุกห้อง ไม่ใช่กองอยู่ห้องเดียว', () => {
    for (const room of HALL_ROOMS) {
      const inRoom = EXHIBIT_SLOTS.filter((s) => s.roomId === room.id)
      expect(inRoom.length, `${room.name} ไม่มีที่จัดแสดงเลย`).toBeGreaterThan(0)
    }
  })

  it('บอกชื่อห้องที่ยืนอยู่ได้ และไม่มีห้องไหนทับกัน', () => {
    expect(roomAt(spawnX, spawnZ)?.id).toBe('hall')
    for (const room of HALL_ROOMS) {
      const cx = (room.rect.xMin + room.rect.xMax) / 2
      const cz = (room.rect.zMin + room.rect.zMax) / 2
      expect(roomAt(cx, cz)?.id, `กลาง ${room.name} ตอบเป็นห้องอื่น`).toBe(room.id)
    }
  })

  it('ให้ทุกห้องใหญ่สมกับเป็นห้องจัดแสดง', () => {
    for (const room of HALL_ROOMS) {
      const width = room.rect.xMax - room.rect.xMin
      const depth = room.rect.zMax - room.rect.zMin
      expect(Math.min(width, depth), `${room.name} แคบเกินไป`).toBeGreaterThanOrEqual(16)
    }
  })

  it('ไม่ให้เสาของฉากหลังทับฐานรูปปั้น', () => {
    // เสาในโมเดล Blender ตั้งคั่นระหว่างช่อง ถ้าผังช่องเปลี่ยนแล้วเสาไม่ขยับตาม
    // เสาจะงอกออกมาจากกลางรูปปั้น
    const plinths = exhibitColliders(EXHIBIT_SLOTS.length)
    for (const p of BACKDROP_COLLIDERS) {
      for (const s of plinths) {
        const overlap =
          Math.abs(p.x - s.x) < (p.width + s.width) / 2 && Math.abs(p.z - s.z) < (p.depth + s.depth) / 2
        expect(overlap, `เสาที่ x = ${p.x} ทับฐานที่ (${s.x}, ${s.z})`).toBe(false)
      }
    }
  })
})
