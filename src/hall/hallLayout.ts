import type { Region, Wall } from '../game/dungeon'
import { WALL_THICKNESS } from '../game/dungeon'
import type { DecorationKind } from '../game/levels'

// ผังของหอเชิดชูเกียรติ — ห้องโถงเดียว
//
// ใช้ Region/Wall ชุดเดียวกับดันเจี้ยน ซึ่งเป็นเหตุผลที่ห้องนี้เดินได้โดยไม่ต้อง
// เขียนระบบเดินใหม่เลย — canStandAt(), findPath() และ useWalker ทำงานกับสองค่านี้
// อยู่แล้ว หอเกียรติยศจึงเป็นแค่ "ด่านที่ไม่มีมอนสเตอร์"
//
// เคยเป็นห้าห้องแล้วลดเหลือสอง ตอนนี้เหลือห้องเดียว 34×18 — เห็นของจัดแสดง
// ทั้งหอได้จากจุดเดียว เดินถึงป้ายไกลสุดในไม่กี่วินาที ห้องที่ใหญ่กว่านี้ไม่ได้
// ทำให้หอดูยิ่งใหญ่ขึ้น มันแค่ทำให้ต้องเดินนานขึ้นกว่าจะเจอป้ายถัดไป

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

export const HALL_ROOMS: HallRoom[] = [
  {
    id: 'hall',
    name: 'หอเชิดชูเกียรติ',
    subtitle: 'ผู้พิชิตดันเจี้ยนไพทอน',
    rect: { xMin: -17, xMax: 17, zMin: -8, zMax: 10 },
    doors: [],
  },
]

const ROOM = Object.fromEntries(HALL_ROOMS.map((r) => [r.id, r])) as Record<string, HallRoom>

export const HALL_REGIONS: Region[] = HALL_ROOMS.map((r) => r.rect)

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

export const HALL_WALLS: Wall[] = HALL_ROOMS.flatMap(roomWalls)

// จุดที่ผู้เข้าชมโผล่มา — กลางห้องค่อนไปทางหน้า เห็นของจัดแสดงทั้งหอในภาพเดียว
export const HALL_SPAWN: [number, number, number] = [0, 0.6, 7]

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

// ลำดับของช่องคือลำดับที่คนในหอถูกวาง และ slotsForRoom คืนผนังเหนือก่อนเสมอ
// คนแรกในรายการจึงได้ผนังหลัง ซึ่งเป็นผนังที่หันหน้าเข้าหาคนที่เพิ่งเดินเข้ามา
export const EXHIBIT_SLOTS: ExhibitSlot[] = slotsForRoom(ROOM.hall)

// ขนาดฐานรูปปั้น (กว้าง = ลึก) ใช้ทั้งตอนวาดและตอนกันไม่ให้เดินทะลุ
export const PLINTH_SIZE = 1.3

// ยืนใกล้ฐานเท่านี้ถึงจะกด E ดูประวัติได้ กว้างกว่าตัวฐานพอสมควร เพื่อให้เดิน
// เฉียด ๆ ก็ติด ไม่ต้องเล็งยืนให้ตรงหน้าป้ายพอดี
export const INSPECT_RANGE = 3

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
// ของตกแต่ง — สิ่งที่ทำให้ห้องนี้เป็นหอเกียรติยศ ไม่ใช่ห้องเปล่าที่มีป้ายติดผนัง
//
// ใช้ props ชุดเดียวกับดันเจี้ยน (DungeonProps) กลางห้องเว้นโล่งไว้เป็นทางเดิน
// พรมแดง ของตกแต่งจึงเกาะอยู่ริมและตามมุมเท่านั้น — ห้องเดียวขนาดนี้ไม่มีที่ว่าง
// ให้ตั้งเกาะกลางห้องโดยไม่บังของจัดแสดงที่ผนังตรงข้าม
// ---------------------------------------------------------------------------

export type HallDecoration = {
  kind: DecorationKind
  position: [number, number, number]
  rotationY?: number
  color?: string
  // ของชิ้นใหญ่ที่เดินทะลุไม่ได้ ตัวเลขคือความกว้าง/ลึกของกล่องที่กั้น
  solid?: number
}

const HALL = ROOM.hall.rect

// คบไฟติดผนัง วางไว้ "ระหว่าง" ช่องจัดแสดงสองช่องที่ติดกันบนผนังเดียวกัน
//
// คำนวณจาก EXHIBIT_SLOTS แทนที่จะพิมพ์พิกัดไว้ ด้วยเหตุผลเดียวกับที่ช่องจัดแสดง
// คำนวณจากขนาดห้อง: แก้ขนาดห้องหรือระยะห่างช่องเมื่อไหร่ คบไฟขยับตามเอง ไม่มี
// วันหลุดไปอยู่กลางป้ายหรือซ้อนกันเอง
//
// ผลทางภาพคือห้องสว่างเป็นจังหวะ แทนที่จะสว่างเท่ากันทั้งห้องจาก ambient อย่างเดียว
// — แต่ละป้ายได้เงาและไฮไลต์ของตัวเองจากคบไฟที่ขนาบอยู่
//
// ยกเว้นผนังเหนือ: ฉากหลัง HallBackdrop.glb มีเสาอยู่ที่ x = -15..15 ทุก 5 หน่วย
// ซึ่งตกตรงจุดกึ่งกลางระหว่างช่องจัดแสดงพอดี คบไฟที่นั่นจะจมอยู่ในเสา
// (เสาทำหน้าที่คั่นช่องแทนอยู่แล้ว)
function wallTorches(): HallDecoration[] {
  const out: HallDecoration[] = []
  // จัดกลุ่มตามทิศที่หัน = ตามผนัง ไล่ดูช่องที่ติดกันใน EXHIBIT_SLOTS ตรง ๆ
  // ไม่ได้ เพราะลำดับในนั้นสลับเหนือ/ใต้ทุกคู่ (slotsForRoom วนทีละ x แล้ว push
  // ทั้งสองผนัง) ช่องที่อยู่ติดกันในอาร์เรย์จึงแทบไม่เคยอยู่ผนังเดียวกัน
  const byWall = new Map<number, ExhibitSlot[]>()
  for (const slot of EXHIBIT_SLOTS) {
    // ผนังเหนือมีเสาของฉากหลังคั่นช่องอยู่แล้ว
    if (slot.rotationY === 0) continue
    const group = byWall.get(slot.rotationY)
    if (group) group.push(slot)
    else byWall.set(slot.rotationY, [slot])
  }

  // ถอยจากแนวฐานเข้าไปชิดผนัง — ฐานอยู่ห่างผนัง WALL_OFFSET และคบไฟเป็นของ
  // ที่แขวนบนผนัง ไม่ใช่ของที่ตั้งบนพื้น
  const back = WALL_OFFSET - 0.4

  for (const [rotationY, group] of byWall) {
    // ผนังเหนือ/ใต้เรียงตามแกน x ผนังตะวันตก/ตะวันออกเรียงตามแกน z
    const alongX = Math.abs(Math.sin(rotationY)) < 0.5
    group.sort((a, b) => (alongX ? a.position[0] - b.position[0] : a.position[1] - b.position[1]))
    for (let i = 1; i < group.length; i++) {
      const midX = (group[i - 1].position[0] + group[i].position[0]) / 2
      const midZ = (group[i - 1].position[1] + group[i].position[1]) / 2
      out.push({
        kind: 'torch',
        position: [midX - Math.sin(rotationY) * back, 0, midZ - Math.cos(rotationY) * back],
        color: '#ffb457',
      })
    }
  }
  return out
}

export const HALL_DECORATIONS: HallDecoration[] = [
  ...wallTorches(),

  // เชิงเทียนสี่มุม — มุมห้องเป็นที่ที่ช่องจัดแสดงเว้นไว้อยู่แล้ว (CORNER_MARGIN)
  // จึงไม่ชนกัน
  { kind: 'brazier', position: [HALL.xMin + 2, 0, HALL.zMin + 2], color: '#ffcf8a' },
  { kind: 'brazier', position: [HALL.xMax - 2, 0, HALL.zMin + 2], color: '#ffcf8a' },
  { kind: 'brazier', position: [HALL.xMin + 2, 0, HALL.zMax - 2], color: '#ffcf8a' },
  { kind: 'brazier', position: [HALL.xMax - 2, 0, HALL.zMax - 2], color: '#ffcf8a' },

  // วงรูนกลางห้องกับคริสตัลสองข้าง ไม่มี collider เพราะวงรูนแบนกับพื้น
  // และคริสตัลอยู่นอกแนวพรม
  { kind: 'runeCircle', position: [0, 0, 1], color: '#f0c85a' },
  { kind: 'crystal', position: [-6.5, 0, 1], color: '#ffd98a' },
  { kind: 'crystal', position: [6.5, 0, 1], color: '#ffd98a' },

  // ตำราลอยได้เหนือวงรูน ของศักดิ์สิทธิ์ชิ้นแรกที่เห็นตอนเดินเข้ามา
  { kind: 'tome', position: [0, 0, 1], color: '#f0c85a' },
]

// ของตกแต่งที่เดินทะลุไม่ได้ — เทียบเท่า levelColliders() ของฝั่งด่าน
export const DECORATION_COLLIDERS: Wall[] = HALL_DECORATIONS.filter((d) => d.solid).map((d) => ({
  x: d.position[0],
  z: d.position[2],
  width: d.solid!,
  depth: d.solid!,
}))

// ---------------------------------------------------------------------------
// ฉากหลังผนังเหนือ (public/models/hall/HallBackdrop.glb จาก
// blender/build_hall_backdrop.py) — เสาเจ็ดต้นคั่นระหว่างช่องจัดแสดง
// ตัวเลขต้องตรงกับ PILLAR_XS / BASE_W / WALL_Y ในสคริปต์ Blender
// ฐานเสายื่นจากผนังเข้ามา 1.2 หน่วย เดินทะลุได้ถ้าไม่กันไว้ตรงนี้
// ---------------------------------------------------------------------------
export const BACKDROP_PILLAR_XS = [-15, -10, -5, 0, 5, 10, 15]
const PILLAR_BASE = 1.2
const BACKDROP_WALL_Z = -7.9

export const BACKDROP_COLLIDERS: Wall[] = BACKDROP_PILLAR_XS.map((x) => ({
  x,
  z: BACKDROP_WALL_Z + PILLAR_BASE / 2,
  width: PILLAR_BASE,
  depth: PILLAR_BASE,
}))

// ห้องที่จุด (x, z) อยู่ — ใช้บอกชื่อห้องที่กำลังเดินอยู่
export function roomAt(x: number, z: number): HallRoom | null {
  return (
    HALL_ROOMS.find(
      (r) => x >= r.rect.xMin && x <= r.rect.xMax && z >= r.rect.zMin && z <= r.rect.zMax,
    ) ?? null
  )
}
