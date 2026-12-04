import { useEffect, useState } from 'react'
import { HallOfFame } from './HallOfFame'
import { useGameStore } from '../game/store'

// ปุ่มเปิดหอเชิดชูเกียรติ อยู่แถวเดียวกับโปรไฟล์/กระดานอันดับมุมบนขวา
//
// ตัวหอโหลดเฉพาะตอนเปิดจริง ไม่ได้ค้างอยู่หลังฉากดันเจี้ยน — มันมี canvas
// ของตัวเองพร้อมโมเดลตัวละครหนึ่งตัวต่อหนึ่งป้าย ซึ่งไม่ใช่ของที่ควรเรนเดอร์
// ทิ้งไว้ระหว่างที่ผู้เล่นกำลังสู้อยู่
export function HallButton() {
  const [open, setOpen] = useState(false)
  const setHallOpen = useGameStore((s) => s.setHallOpen)

  // บอกฝั่งดันเจี้ยนว่าหยุดไว้ก่อน — ทั้งสองฉากใช้คีย์บอร์ดและ clickMove ตัว
  // เดียวกัน (ดู store.hallOpen) ตั้งผ่าน effect ไม่ใช่ใน onClick เพื่อให้การ
  // ปลดคืนเกิดขึ้นแน่นอนแม้คอมโพเนนต์นี้ถูกถอดทั้งอันระหว่างที่หอยังเปิดอยู่
  useEffect(() => {
    setHallOpen(open)
    return () => setHallOpen(false)
  }, [open, setHallOpen])

  return (
    <>
      <button
        type="button"
        className="hall-toggle"
        onClick={() => setOpen((v) => !v)}
        title="หอเชิดชูเกียรติ"
        aria-label="หอเชิดชูเกียรติ"
      >
        🏛<span className="hud-btn-label"> หอเกียรติยศ</span>
      </button>
      {open && <HallOfFame onClose={() => setOpen(false)} />}
    </>
  )
}
