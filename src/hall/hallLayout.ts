import type { Region, Wall } from '../game/dungeon'
import { WALL_THICKNESS } from '../game/dungeon'

// ผังของหอเชิดชูเกียรติ
//
// ใช้ Region/Wall ชุดเดียวกับดันเจี้ยน ซึ่งเป็นเหตุผลที่ห้องนี้เดินได้โดยไม่ต้อง
// เขียนระบบเดินใหม่เลย — canStandAt(), findPath() และ Player ทำงานกับสองค่านี้
// อยู่แล้ว หอเกียรติยศจึงเป็นแค่ "ด่านที่ไม่มีมอนสเตอร์"
//
// ห้องวางเป็นรูปกางเขน: เดินเข้ามาทางใต้ ผ่านโถงต้อนรับ ขึ้นเหนือไปห้องโถงใหญ่
// แล้วแยกซ้าย-ขวาไปปีกสองข้าง หรือตรงขึ้นไปห้องเกียรติยศสูงสุด ทุกห้องเชื่อมกัน
// ด้วยช่องว่างบนกำแพง ไม่ใช่ประตูที่ต้องกด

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
  // ชื่อที่ขึ้นบนป้ายห้องตอนเดินเข้าไป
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

const DOOR_WIDTH = 4
const WIDE_DOOR = 6

export const HALL_ROOMS: HallRoom[] = [
  {
    id: 'entrance',
    name: 'โถงต้อนรับ',
    subtitle: 'ทางเข้าหอเชิดชูเกียรติ',
    rect: { xMin: -11, xMax: 11, zMin: 12, zMax: 30 },
    doors: [{ side: 'north', at: 0, width: DOOR_WIDTH }],
  },
  {
    id: 'great-hall',
    name: 'ห้องโถงใหญ่',
    subtitle: 'ผู้พิชิตดันเจี้ยนไพทอน',
    rect: { xMin: -16, xMax: 16, zMin: -12, zMax: 8 },
    doors: [
      { side: 'south', at: 0, width: DOOR_WIDTH },
      { side: 'north', at: 0, width: DOOR_WIDTH },
      { side: 'west', at: -2, width: WIDE_DOOR },
      { side: 'east', at: -2, width: WIDE_DOOR },
    ],
  },
  {
    id: 'west-wing',
    name: 'ปีกตะวันตก',
    subtitle: 'ผู้บุกเบิก',
    rect: { xMin: -40, xMax: -22, zMin: -11, zMax: 7 },
    doors: [{ side: 'east', at: -2, width: WIDE_DOOR }],
  },
  {
    id: 'east-wing',
    name: 'ปีกตะวันออก',
    subtitle: 'ผู้สืบทอด',
    rect: { xMin: 22, xMax: 40, zMin: -11, zMax: 7 },
    doors: [{ side: 'west', at: -2, width: WIDE_DOOR }],
  },
  {
    id: 'apex',
    name: 'ห้องเกียรติยศสูงสุด',
    subtitle: 'ที่ของผู้มาถึงก่อนใคร',
    rect: { xMin: -10, xMax: 10, zMin: -32, zMax: -16 },
    doors: [{ side: 'south', at: 0, width: DOOR_WIDTH }],
  },
]

const ROOM = Object.fromEntries(HALL_ROOMS.map((r) => [r.id, r])) as Record<string, HallRoom>

// ทางเชื่อมระหว่างห้อง เป็น region ของตัวเองเพื่อให้พื้นต่อกันจริง
// ขอบของแต่ละอันตรงกับขอบห้องสองฝั่งพอดี และความกว้างตรงกับช่องประตูที่เจาะไว้
//
// `axis` คือแนวที่ "เดินผ่าน" ไม่ใช่แนวของกำแพง และต้องเขียนไว้ตรง ๆ ไม่ใช่
// เดาจากอัตราส่วนกว้าง-ลึก: ทางเชื่อมทุกเส้นที่นี่เป็นสี่เหลี่ยมจัตุรัสพอดี
// (4×4 และ 6×6) การเดาจึงตอบไม่ได้ และตอนที่เดา มันกั้นกำแพงขวางหน้าทางเดิน
// เหนือ-ใต้ทั้งสองเส้นจนหอขาดเป็นสองส่วน
type Corridor = { rect: Region; axis: 'ns' | 'ew' }

const CORRIDORS: Corridor[] = [
  { rect: { xMin: -2, xMax: 2, zMin: 8, zMax: 12 }, axis: 'ns' }, // โถงต้อนรับ → ห้องโถงใหญ่
  { rect: { xMin: -22, xMax: -16, zMin: -5, zMax: 1 }, axis: 'ew' }, // ห้องโถงใหญ่ → ปีกตะวันตก
  { rect: { xMin: 16, xMax: 22, zMin: -5, zMax: 1 }, axis: 'ew' }, // ห้องโถงใหญ่ → ปีกตะวันออก
  { rect: { xMin: -2, xMax: 2, zMin: -16, zMax: -12 }, axis: 'ns' }, // ห้องโถงใหญ่ → ห้องเกียรติยศสูงสุด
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

// สร้างกำแพงรอบห้องหนึ่งจาก rect + รายการประตู
//
// เขียนเป็นฟังก์ชันแทนที่จะไล่พิมพ์พิกัดทีละชิ้นเหมือน levels.ts เพราะห้องที่นี่
// ใหญ่และมีประตูหลายบาน ผนังที่ปิดสนิทโดยไม่ตั้งใจแค่บานเดียวก็ตัดห้องนั้น
// ออกจากหอทั้งหอ และจะไม่มีอะไรฟ้องจนกว่าจะเดินไปชนเอง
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

// จุดที่ผู้เข้าชมโผล่มา — กลางโถงต้อนรับ ค่อนไปทางประตูเข้า
export const HALL_SPAWN: [number, number, number] = [0, 0.6, 26]

// ---------------------------------------------------------------------------
// ช่องจัดแสดง
// ---------------------------------------------------------------------------

export type ExhibitSlot = {
  // ตำแหน่งฐานรูปปั้น ตัวป้ายอยู่ชิดผนังด้านหลังอีกที (ดู HallScene)
  position: [number, number]
  // หันหน้าเข้ากลางห้อง (เรเดียน รอบแกน Y)
  rotationY: number
  roomId: string
}

// ระยะจากผนังถึงกึ่งกลางฐาน เว้นให้เดินผ่านหน้าป้ายได้ไม่ชนฐาน
const WALL_OFFSET = 1.6
// ระยะห่างระหว่างป้ายสองอันบนผนังเดียวกัน
const SLOT_SPACING = 5
// เว้นมุมห้องไว้ ป้ายชิดมุมจะถูกผนังอีกด้านบังตอนเดินดู
const CORNER_MARGIN = 3.5
// ช่องที่ตกใกล้ประตูเกินกว่านี้ถูกตัดทิ้ง — ครึ่งความกว้างประตู บวกที่ว่างให้
// เดินผ่านหน้าฐานได้
const DOOR_CLEARANCE = 2.5

function slotsForRoom(room: HallRoom): ExhibitSlot[] {
  const { xMin, xMax, zMin, zMax } = room.rect
  const slots: ExhibitSlot[] = []

  // กระจายช่องให้อยู่กึ่งกลางผนัง แทนที่จะไล่จากปลายด้านหนึ่ง ป้ายจะได้ไม่กองอยู่
  // ข้างเดียวเวลาผนังยาวไม่พอดีกับระยะห่าง
  const along = (from: number, to: number) => {
    const span = to - from - CORNER_MARGIN * 2
    if (span < 0) return []
    const count = Math.floor(span / SLOT_SPACING) + 1
    const used = (count - 1) * SLOT_SPACING
    const start = from + (to - from - used) / 2
    return Array.from({ length: count }, (_, i) => start + i * SLOT_SPACING)
  }

  // ช่องที่ตกตรงประตูของผนังด้านนั้นถูกตัดทิ้ง ไม่ใช่ตัดทั้งผนัง — ประตูกว้าง
  // แค่ 4-6 หน่วยจากผนังที่ยาว 20-32 หน่วย การตัดทั้งด้านทิ้งคือการทิ้งที่
  // จัดแสดงเกือบทั้งห้องโถงใหญ่ไปเปล่า ๆ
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

// ลำดับของช่องคือลำดับที่คนในหอถูกวาง: ห้องเกียรติยศสูงสุดก่อน แล้วไล่ออกมา
// คนแรกในรายการจึงได้ที่ที่ดีที่สุดเสมอ
export const EXHIBIT_SLOTS: ExhibitSlot[] = [
  ...slotsForRoom(ROOM.apex),
  ...slotsForRoom(ROOM['great-hall']),
  ...slotsForRoom(ROOM['west-wing']),
  ...slotsForRoom(ROOM['east-wing']),
  ...slotsForRoom(ROOM.entrance),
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

// ห้องที่จุด (x, z) อยู่ — ใช้บอกชื่อห้องที่กำลังเดินอยู่
export function roomAt(x: number, z: number): HallRoom | null {
  return (
    HALL_ROOMS.find(
      (r) => x >= r.rect.xMin && x <= r.rect.xMax && z >= r.rect.zMin && z <= r.rect.zMax,
    ) ?? null
  )
}
