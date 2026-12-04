import type { Region, Wall } from '../game/dungeon'
import { WALL_THICKNESS } from '../game/dungeon'
import type { DecorationKind } from '../game/levels'

// ผังของหอเชิดชูเกียรติ — หอสมุดศักดิ์สิทธิ์สองห้อง
//
// ใช้ Region/Wall ชุดเดียวกับดันเจี้ยน ซึ่งเป็นเหตุผลที่ห้องนี้เดินได้โดยไม่ต้อง
// เขียนระบบเดินใหม่เลย — canStandAt(), findPath() และ useWalker ทำงานกับสองค่านี้
// อยู่แล้ว หอเกียรติยศจึงเป็นแค่ "ด่านที่ไม่มีมอนสเตอร์"
//
// เดิมเป็นห้าห้องวางเป็นรูปกางเขน ซึ่งกว้างเกินกว่าที่หอขนาดนี้ต้องการ: ป้าย
// ยี่สิบกว่าอันกระจายอยู่ในห้องที่เดินถึงกันไม่ได้ในสายตาเดียว ทำให้รู้สึกเหมือน
// เดินหลง ไม่ใช่เดินชม ตอนนี้เหลือสองห้องที่มองเห็นกันผ่านประตูกลาง —
// หอสมุดใหญ่ที่เดินเข้ามาเจอ และห้องในสุดที่ต้องเดินผ่านหอสมุดไปเท่านั้น

export type DoorSide = 'north' | 'south' | 'east' | 'west'

// ช่องประตูบนผนังด้านหนึ่ง `at` คือกึ่งกลางช่อง (x สำหรับ north/south,
// z สำหรับ east/west)
export type Doorway = {
  side: DoorSide
  at: number
  width: number
}

export type HallRoom = {
  id: string
  name: string
  subtitle: string
  rect: Region
  doors: Doorway[]
}

// ---------------------------------------------------------------------------
// ห้องและประตู — ตารางเดียวที่ทั้งกำแพงและช่องจัดแสดงอ่านร่วมกัน
//
// ที่ต้องมาจากที่เดียวกันเพราะสองอย่างนี้ขัดกันเองได้ง่ายมาก: ถ้าคำนวณช่อง
// จัดแสดงแยกจากประตู ฐานรูปปั้นจะไปยืนขวางทางเดินระหว่างห้องโดยไม่มีอะไรฟ้อง
// ---------------------------------------------------------------------------

const GATE_WIDTH = 6

export const HALL_ROOMS: HallRoom[] = [
  {
    id: 'library',
    name: 'หอสมุดแห่งเกียรติยศ',
    subtitle: 'บันทึกของผู้พิชิตดันเจี้ยนไพทอน',
    rect: { xMin: -20, xMax: 20, zMin: -12, zMax: 18 },
    doors: [{ side: 'north', at: 0, width: GATE_WIDTH }],
  },
  {
    id: 'sanctum',
    name: 'ห้องในสุด',
    subtitle: 'แท่นบูชาของผู้มาถึงก่อนใคร',
    rect: { xMin: -13, xMax: 13, zMin: -34, zMax: -16 },
    doors: [{ side: 'south', at: 0, width: GATE_WIDTH }],
  },
]

const ROOM = Object.fromEntries(HALL_ROOMS.map((r) => [r.id, r])) as Record<string, HallRoom>

// ทางเชื่อม เป็น region ของตัวเองเพื่อให้พื้นต่อกันจริง ขอบตรงกับขอบห้องสองฝั่ง
// พอดี และความกว้างตรงกับช่องประตูที่เจาะไว้
//
// `axis` คือแนวที่ "เดินผ่าน" และต้องเขียนไว้ตรง ๆ ไม่ใช่เดาจากอัตราส่วน
// กว้าง-ลึก: ทางเชื่อมเป็นสี่เหลี่ยมจัตุรัสได้ (และเคยเป็น) การเดาจึงตอบไม่ได้
// ตอนที่เดา มันกั้นกำแพงขวางหน้าทางเดินจนหอขาดเป็นสองส่วน
type Corridor = { rect: Region; axis: 'ns' | 'ew' }

const CORRIDORS: Corridor[] = [
  { rect: { xMin: -3, xMax: 3, zMin: -16, zMax: -12 }, axis: 'ns' },
]

export const HALL_REGIONS: Region[] = [
  ...HALL_ROOMS.map((r) => r.rect),
  ...CORRIDORS.map((c) => c.rect),
]

// ---------------------------------------------------------------------------
// กำแพง
// ---------------------------------------------------------------------------

// ไล่จากปลายด้านหนึ่งไปอีกด้าน เว้นช่วงที่เป็นประตูไว้ คืนช่วงที่ยังเป็นผนังจริง
function segments(from: number, to: number, cuts: Doorway[]): [number, number][] {
  const sorted = [...cuts].sort((a, b) => a.at - b.at)
  const out: [number, number][] = []
  let cursor = from
  for (const cut of sorted) {
    const start = cut.at - cut.width / 2
    if (start > cursor) out.push([cursor, start])
    cursor = Math.max(cursor, cut.at + cut.width / 2)
  }
  if (cursor < to) out.push([cursor, to])
  return out
}

function roomWalls(room: HallRoom): Wall[] {
  const { xMin, xMax, zMin, zMax } = room.rect
  const walls: Wall[] = []
  const on = (side: DoorSide) => room.doors.filter((d) => d.side === side)

  // north = ฝั่ง z น้อย ตามแกนเดียวกับที่ levels.ts ใช้
  for (const [a, b] of segments(xMin, xMax, on('north'))) {
    walls.push({ x: (a + b) / 2, z: zMin, width: b - a, depth: WALL_THICKNESS })
  }
  for (const [a, b] of segments(xMin, xMax, on('south'))) {
    walls.push({ x: (a + b) / 2, z: zMax, width: b - a, depth: WALL_THICKNESS })
  }
  for (const [a, b] of segments(zMin, zMax, on('west'))) {
    walls.push({ x: xMin, z: (a + b) / 2, width: WALL_THICKNESS, depth: b - a })
  }
  for (const [a, b] of segments(zMin, zMax, on('east'))) {
    walls.push({ x: xMax, z: (a + b) / 2, width: WALL_THICKNESS, depth: b - a })
  }
  return walls
}

// ผนังสองข้างของทางเชื่อม — ทางเดินไม่ได้ยืมผนังจากห้องไหน จึงต้องกั้นเอง
// วางให้กล่องผนังอยู่ "นอก" region ของทางเดินพอดี ไม่กินพื้นที่เดิน
// และกั้นเฉพาะสองข้างของแนวที่เดิน ปลายทั้งสองเปิดไว้ให้ต่อกับห้อง
function corridorWalls({ rect, axis }: Corridor): Wall[] {
  const half = WALL_THICKNESS / 2
  const midX = (rect.xMin + rect.xMax) / 2
  const midZ = (rect.zMin + rect.zMax) / 2
  return axis === 'ns'
    ? [
        { x: rect.xMin - half, z: midZ, width: WALL_THICKNESS, depth: rect.zMax - rect.zMin },
        { x: rect.xMax + half, z: midZ, width: WALL_THICKNESS, depth: rect.zMax - rect.zMin },
      ]
    : [
        { x: midX, z: rect.zMin - half, width: rect.xMax - rect.xMin, depth: WALL_THICKNESS },
        { x: midX, z: rect.zMax + half, width: rect.xMax - rect.xMin, depth: WALL_THICKNESS },
      ]
}

export const HALL_WALLS: Wall[] = [
  ...HALL_ROOMS.flatMap(roomWalls),
  ...CORRIDORS.flatMap(corridorWalls),
]

// จุดที่ผู้เข้าชมโผล่มา — ปลายหอสมุดฝั่งตรงข้ามประตูใน มองเห็นห้องทั้งห้อง
// และเห็นประตูที่เปิดไปห้องในสุดอยู่ลิบ ๆ ตั้งแต่ก้าวแรก
export const HALL_SPAWN: [number, number, number] = [0, 0.6, 15]

// ---------------------------------------------------------------------------
// ช่องจัดแสดง
// ---------------------------------------------------------------------------

export type ExhibitSlot = {
  position: [number, number]
  // หันหน้าเข้ากลางห้อง (เรเดียน รอบแกน Y)
  rotationY: number
  roomId: string
}

const WALL_OFFSET = 1.6
const SLOT_SPACING = 5
const CORNER_MARGIN = 3.5
// ช่องที่ตกใกล้ประตูเกินกว่านี้ถูกตัดทิ้ง — ครึ่งความกว้างประตู บวกที่ว่างให้
// เดินผ่านหน้าฐานได้
const DOOR_CLEARANCE = 2.5

function slotsForRoom(room: HallRoom): ExhibitSlot[] {
  const { xMin, xMax, zMin, zMax } = room.rect
  const slots: ExhibitSlot[] = []

  // กระจายช่องให้อยู่กึ่งกลางผนัง แทนที่จะไล่จากปลายด้านหนึ่ง ป้ายจะได้ไม่กอง
  // อยู่ข้างเดียวเวลาผนังยาวไม่พอดีกับระยะห่าง
  const along = (from: number, to: number) => {
    const span = to - from - CORNER_MARGIN * 2
    if (span < 0) return []
    const count = Math.floor(span / SLOT_SPACING) + 1
    const used = (count - 1) * SLOT_SPACING
    const start = from + (to - from - used) / 2
    return Array.from({ length: count }, (_, i) => start + i * SLOT_SPACING)
  }

  // ตัดเฉพาะช่องที่ตกตรงประตู ไม่ใช่ตัดทั้งผนัง — ประตูกว้าง 6 หน่วยบนผนังที่
  // ยาว 26-40 หน่วย การตัดทั้งด้านทิ้งคือการทิ้งที่จัดแสดงเกือบทั้งห้อง
  const clear = (side: DoorSide, at: number) =>
    !room.doors.some((d) => d.side === side && Math.abs(d.at - at) < d.width / 2 + DOOR_CLEARANCE)

  for (const x of along(xMin, xMax)) {
    if (clear('north', x)) slots.push({ position: [x, zMin + WALL_OFFSET], rotationY: 0, roomId: room.id })
    if (clear('south', x)) slots.push({ position: [x, zMax - WALL_OFFSET], rotationY: Math.PI, roomId: room.id })
  }
  for (const z of along(zMin, zMax)) {
    if (clear('west', z)) slots.push({ position: [xMin + WALL_OFFSET, z], rotationY: Math.PI / 2, roomId: room.id })
    if (clear('east', z)) slots.push({ position: [xMax - WALL_OFFSET, z], rotationY: -Math.PI / 2, roomId: room.id })
  }
  return slots
}

// ลำดับของช่องคือลำดับที่คนในหอถูกวาง: ห้องในสุดก่อน คนแรกในรายการจึงได้ที่ที่
// ดีที่สุด — แท่นในห้องที่ต้องเดินผ่านหอสมุดทั้งหอไปถึง
export const EXHIBIT_SLOTS: ExhibitSlot[] = [
  ...slotsForRoom(ROOM.sanctum),
  ...slotsForRoom(ROOM.library),
]

// ขนาดฐานรูปปั้น (กว้าง = ลึก) ใช้ทั้งตอนวาดและตอนกันไม่ให้เดินทะลุ
export const PLINTH_SIZE = 1.3

// ฐานรูปปั้นในรูปของสิ่งกีดขวาง สำหรับ N ช่องแรกที่มีคนอยู่จริง
//
// ส่งเข้า canStandAt()/findPath() คู่กับ HALL_WALLS เหมือนที่ด่านส่งกำแพงบวก
// propCollision เข้าไปด้วยกัน — ฐานที่เดินทะลุได้จะทำให้ผู้เข้าชมเดินผ่ากลาง
// รูปปั้นของคนที่หอนี้สร้างขึ้นมาเพื่อยกย่อง
export function exhibitColliders(count: number): Wall[] {
  return EXHIBIT_SLOTS.slice(0, count).map((slot) => ({
    x: slot.position[0],
    z: slot.position[1],
    width: PLINTH_SIZE,
    depth: PLINTH_SIZE,
  }))
}

// ---------------------------------------------------------------------------
// ของตกแต่ง — สิ่งที่ทำให้สองห้องนี้เป็น "หอสมุด" ไม่ใช่ห้องเปล่าที่มีป้ายติดผนัง
//
// ใช้ props ชุดเดียวกับดันเจี้ยน (DungeonProps) ตู้หนังสือกับโต๊ะอ่านหนังสือ
// มาจากด่าน 5 ซึ่งเป็นหอสมุดอยู่แล้ว ส่วนเชิงเทียน คริสตัล และวงรูนคือส่วนที่
// ทำให้มันเป็นหอสมุด "ศักดิ์สิทธิ์" ไม่ใช่ห้องสมุดเฉย ๆ
// ---------------------------------------------------------------------------

export type HallDecoration = {
  kind: DecorationKind
  position: [number, number, number]
  rotationY?: number
  color?: string
  // ของชิ้นใหญ่ที่เดินทะลุไม่ได้ ตัวเลขคือความกว้าง/ลึกของกล่องที่กั้น
  solid?: number
}

const LIB = ROOM.library.rect
const SANC = ROOM.sanctum.rect

export const HALL_DECORATIONS: HallDecoration[] = [
  // ตู้หนังสือตั้งเป็นเกาะกลางหอสมุด สองแถวขนาบทางเดินกลาง ทำให้ห้องกว้าง ๆ
  // มีอะไรให้เดินอ้อม แทนที่จะเป็นลานโล่งที่เดินตรงจากประตูถึงประตู
  ...[-6, 0, 6].flatMap((z): HallDecoration[] => [
    { kind: 'bookshelf', position: [-9, 0, z], rotationY: Math.PI / 2, solid: 1.6 },
    { kind: 'bookshelf', position: [9, 0, z], rotationY: -Math.PI / 2, solid: 1.6 },
  ]),
  // โต๊ะอ่านหนังสือกลางทางเดิน พร้อมตะเกียงของมันเอง
  { kind: 'desk', position: [0, 0, 2], rotationY: 0, solid: 1.5 },
  { kind: 'desk', position: [0, 0, 10], rotationY: Math.PI, solid: 1.5 },

  // เชิงเทียนสี่มุมหอสมุด — มุมห้องเป็นที่ที่ช่องจัดแสดงเว้นไว้อยู่แล้ว
  // (CORNER_MARGIN) จึงไม่ชนกัน
  { kind: 'brazier', position: [LIB.xMin + 2, 0, LIB.zMin + 2], color: '#ffcf8a' },
  { kind: 'brazier', position: [LIB.xMax - 2, 0, LIB.zMin + 2], color: '#ffcf8a' },
  { kind: 'brazier', position: [LIB.xMin + 2, 0, LIB.zMax - 2], color: '#ffcf8a' },
  { kind: 'brazier', position: [LIB.xMax - 2, 0, LIB.zMax - 2], color: '#ffcf8a' },

  // ตำราลอยได้เหนือทางเดินกลาง ของศักดิ์สิทธิ์ชิ้นแรกที่เห็นตอนเดินเข้ามา
  { kind: 'tome', position: [0, 0, 6], color: '#f0c85a' },

  // ห้องในสุด: วงรูนกลางห้องกับคริสตัลสองข้าง ไม่มี collider เพราะวงรูนแบนกับพื้น
  { kind: 'runeCircle', position: [0, 0, (SANC.zMin + SANC.zMax) / 2], color: '#f0c85a' },
  { kind: 'crystal', position: [-5, 0, (SANC.zMin + SANC.zMax) / 2], color: '#ffd98a' },
  { kind: 'crystal', position: [5, 0, (SANC.zMin + SANC.zMax) / 2], color: '#ffd98a' },
  { kind: 'brazier', position: [SANC.xMin + 2, 0, SANC.zMin + 2], color: '#ffe0a0' },
  { kind: 'brazier', position: [SANC.xMax - 2, 0, SANC.zMin + 2], color: '#ffe0a0' },
]

// ของตกแต่งที่เดินทะลุไม่ได้ — เทียบเท่า levelColliders() ของฝั่งด่าน
export const DECORATION_COLLIDERS: Wall[] = HALL_DECORATIONS.filter((d) => d.solid).map((d) => ({
  x: d.position[0],
  z: d.position[2],
  width: d.solid!,
  depth: d.solid!,
}))

// ห้องที่จุด (x, z) อยู่ — ใช้บอกชื่อห้องที่กำลังเดินอยู่
export function roomAt(x: number, z: number): HallRoom | null {
  return (
    HALL_ROOMS.find(
      (r) => x >= r.rect.xMin && x <= r.rect.xMax && z >= r.rect.zMin && z <= r.rect.zMax,
    ) ?? null
  )
}
