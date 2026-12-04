import { describe, expect, it } from 'vitest'
import {
  EXHIBIT_SLOTS,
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
// ผู้เข้าชมเดินชนฐานรูปปั้นได้เหมือนเดินชนกำแพง ทุกการทดสอบเรื่องการเดินจึงต้อง
// นับฐานไปด้วย ไม่งั้นจะได้คำตอบของหอที่ไม่มีใครอยู่
const FULL = [...HALL_WALLS, ...exhibitColliders(EXHIBIT_SLOTS.length)]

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

  it('เดินข้ามจากปีกหนึ่งไปอีกปีกหนึ่งได้', () => {
    const west = HALL_ROOMS.find((r) => r.id === 'west-wing')!
    const east = HALL_ROOMS.find((r) => r.id === 'east-wing')!
    const from: [number, number] = [(west.rect.xMin + west.rect.xMax) / 2, (west.rect.zMin + west.rect.zMax) / 2]
    const to: [number, number] = [(east.rect.xMin + east.rect.xMax) / 2, (east.rect.zMin + east.rect.zMax) / 2]
    expect(findPath(from[0], from[1], to[0], to[1], HALL_REGIONS, FULL)).not.toBeNull()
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
    expect(EXHIBIT_SLOTS.length).toBeGreaterThanOrEqual(30)
  })

  it('กระจายช่องไปทุกห้อง ไม่ใช่กองอยู่ห้องเดียว', () => {
    for (const room of HALL_ROOMS) {
      const inRoom = EXHIBIT_SLOTS.filter((s) => s.roomId === room.id)
      expect(inRoom.length, `${room.name} ไม่มีที่จัดแสดงเลย`).toBeGreaterThan(0)
    }
  })

  it('บอกชื่อห้องที่ยืนอยู่ได้ และไม่มีห้องไหนทับกัน', () => {
    expect(roomAt(spawnX, spawnZ)?.id).toBe('entrance')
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
})
