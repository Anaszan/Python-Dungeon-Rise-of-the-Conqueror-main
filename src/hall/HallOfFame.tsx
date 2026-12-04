import { useEffect, useMemo, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { HallScene } from './HallScene'
import { EXHIBIT_SLOTS, HALL_ROOMS } from './hallLayout'
import { fetchHonorees, type Honoree } from './honorees'

// หอเชิดชูเกียรติเสมือนจริง — ห้องจัดแสดงที่เดินดูได้ สำหรับคนที่พิชิตดันเจี้ยน
//
// เปิดทับทุกอย่างเหมือนแผงโปรไฟล์/กระดานอันดับ (z-index 70) และมี canvas ของ
// ตัวเอง แยกจากฉากดันเจี้ยนที่ค้างอยู่ข้างหลัง — ตัวละครในด่านจึงไม่ขยับตาม
// และกลับออกมาแล้วยังยืนอยู่ที่เดิม
export function HallOfFame({ onClose }: { onClose: () => void }) {
  const [honorees, setHonorees] = useState<Honoree[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [roomId, setRoomId] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchHonorees().then(
      (rows) => {
        if (!cancelled) setHonorees(rows)
      },
      (err) => {
        console.error('โหลดหอเชิดชูเกียรติไม่สำเร็จ:', err)
        if (!cancelled) setError('โหลดรายชื่อไม่สำเร็จ — ฐานข้อมูลอาจยังไม่ได้รัน migration ของหอเกียรติยศ')
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  // Esc ปิดแผงที่เปิดค้างก่อน ถ้าไม่มีก็ออกจากหอ — ลำดับเดียวกับที่เมนูพอสใช้
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (selectedId) setSelectedId(null)
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedId, onClose])

  const selected = useMemo(
    () => honorees?.find((h) => h.id === selectedId) ?? null,
    [honorees, selectedId],
  )
  const room = HALL_ROOMS.find((r) => r.id === roomId) ?? null
  const overflow = honorees ? Math.max(0, honorees.length - EXHIBIT_SLOTS.length) : 0

  return (
    <div className="hall-overlay">
      <div className="hall-canvas">
        <Canvas shadows>
          <HallScene
            honorees={honorees ?? []}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onRoomChange={setRoomId}
            frozen={selected != null}
          />
        </Canvas>
      </div>

      <div className="hall-topbar">
        <div>
          <p className="hall-title">🏛 หอเชิดชูเกียรติ</p>
          <p className="hall-room">
            {room ? `${room.name} — ${room.subtitle}` : 'กำลังเดินระหว่างห้อง'}
          </p>
        </div>
        <button type="button" className="hall-exit" onClick={onClose}>
          ออกจากหอ
        </button>
      </div>

      <p className="hall-hint">
        WASD / ลูกศร เดิน · คลิกพื้นเพื่อเดินไปจุดนั้น · คลิกที่ป้ายเพื่ออ่านประวัติ · Esc ออก
      </p>

      {honorees === null && !error && <div className="hall-notice">กำลังเปิดประตูหอ...</div>}
      {error && <div className="hall-notice hall-notice-error">{error}</div>}
      {honorees?.length === 0 && (
        <div className="hall-notice">
          ยังไม่มีใครได้ขึ้นหอนี้ — แอดมินเพิ่มรายชื่อได้จากแผงแอดมิน หัวข้อ "หอเชิดชูเกียรติ"
        </div>
      )}
      {overflow > 0 && (
        <div className="hall-notice hall-notice-corner">
          ยังมีอีก {overflow} คนที่หอยังไม่มีที่ว่างให้ตั้ง
        </div>
      )}

      {selected && (
        <div className="hall-detail-backdrop" onClick={() => setSelectedId(null)}>
          <div className="hall-detail" onClick={(e) => e.stopPropagation()}>
            {selected.title && <p className="hall-detail-title">{selected.title}</p>}
            <h2 className="hall-detail-name">{selected.displayName}</h2>
            {selected.characterName && (
              <p className="hall-detail-character">ในนาม "{selected.characterName}"</p>
            )}
            <div className="hall-detail-facts">
              {selected.monstersDefeated != null && (
                <span>กำจัดมอนสเตอร์ {selected.monstersDefeated} ตัว</span>
              )}
              {selected.completedAt && (
                <span>
                  พิชิตเมื่อ{' '}
                  {new Date(selected.completedAt).toLocaleDateString('th-TH', { dateStyle: 'long' })}
                </span>
              )}
            </div>
            {selected.tribute && <p className="hall-detail-tribute">{selected.tribute}</p>}
            <button type="button" className="hall-detail-close" onClick={() => setSelectedId(null)}>
              ปิด
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
