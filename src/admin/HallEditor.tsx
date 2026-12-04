import { useEffect, useState } from 'react'
import {
  adminDeleteHonoree,
  adminSyncHallFromScores,
  adminUpsertHonoree,
  fetchHonorees,
  type Honoree,
  type HonoreeDraft,
} from '../hall/honorees'
import { CHARACTER_CLASS_OPTIONS, GENDER_OPTIONS } from '../character/characterOptions'
import { EXHIBIT_SLOTS } from '../hall/hallLayout'

const EMPTY: HonoreeDraft = {
  id: null,
  displayName: '',
  characterName: '',
  title: '',
  tribute: '',
  characterClass: null,
  gender: null,
  skinColor: '',
  shirtColor: '',
  monstersDefeated: null,
  sortOrder: 0,
}

// แผงใส่ข้อมูลคนในหอเชิดชูเกียรติ (ตาราง hall_of_fame — migration 016)
//
// ใส่ได้ทั้งคนที่มีบัญชีในระบบและคนที่ไม่มี — อาจารย์ รุ่นพี่ หรือใครก็ตามที่ควร
// อยู่บนหอนี้ ทุกช่องนอกจากชื่อเป็นช่องที่เว้นว่างได้ ป้ายที่กรอกน้อยก็แค่มี
// ข้อมูลน้อย ไม่ได้พัง
//
// ปุ่มทุกปุ่มที่นี่เรียก RPC ที่ถาม is_admin() ฝั่งเซิร์ฟเวอร์ก่อนเสมอ การที่
// แผงนี้ขึ้นมาให้เห็นไม่ใช่สิ่งที่อนุญาตให้เขียน
export function HallEditor() {
  const [rows, setRows] = useState<Honoree[]>([])
  const [draft, setDraft] = useState<HonoreeDraft>(EMPTY)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)

  const load = async () => {
    try {
      setRows(await fetchHonorees())
      setError(null)
    } catch (err) {
      console.error(err)
      setError('โหลดรายชื่อไม่สำเร็จ — รัน migration ของหอเกียรติยศแล้วหรือยัง')
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const set = (patch: Partial<HonoreeDraft>) => setDraft((d) => ({ ...d, ...patch }))

  const submit = async () => {
    if (draft.displayName.trim() === '') {
      setError('ต้องใส่ชื่อผู้ได้รับเกียรติ')
      return
    }
    setBusy(true)
    setError(null)
    setNote(null)
    try {
      await adminUpsertHonoree({
        ...draft,
        // ช่องว่างเปล่าควรเก็บเป็น null ไม่ใช่สตริงว่าง ป้ายจะได้ไม่ขึ้นบรรทัด
        // เปล่า ๆ คั่นกลาง
        characterName: draft.characterName?.trim() || null,
        title: draft.title?.trim() || null,
        tribute: draft.tribute?.trim() || null,
        skinColor: draft.skinColor?.trim() || null,
        shirtColor: draft.shirtColor?.trim() || null,
      })
      setDraft(EMPTY)
      setNote(draft.id ? 'แก้ไขแล้ว' : 'เพิ่มเข้าหอแล้ว')
      await load()
    } catch (err) {
      console.error(err)
      setError(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ')
    } finally {
      setBusy(false)
    }
  }

  const remove = async (row: Honoree) => {
    if (!window.confirm(`ลบ "${row.displayName}" ออกจากหอเชิดชูเกียรติ?`)) return
    setBusy(true)
    try {
      await adminDeleteHonoree(row.id)
      if (draft.id === row.id) setDraft(EMPTY)
      await load()
    } catch (err) {
      console.error(err)
      setError('ลบไม่สำเร็จ')
    } finally {
      setBusy(false)
    }
  }

  const sync = async () => {
    setBusy(true)
    setError(null)
    try {
      const added = await adminSyncHallFromScores()
      setNote(added > 0 ? `ดึงผู้พิชิตเข้าหอเพิ่ม ${added} คน` : 'ผู้พิชิตทุกคนอยู่บนหอครบแล้ว')
      await load()
    } catch (err) {
      console.error(err)
      setError('ดึงผู้พิชิตไม่สำเร็จ')
    } finally {
      setBusy(false)
    }
  }

  const edit = (row: Honoree) => {
    setDraft({
      id: row.id,
      displayName: row.displayName,
      characterName: row.characterName ?? '',
      title: row.title ?? '',
      tribute: row.tribute ?? '',
      characterClass: row.characterClass,
      gender: row.gender,
      skinColor: row.skinColor ?? '',
      shirtColor: row.shirtColor ?? '',
      monstersDefeated: row.monstersDefeated,
      sortOrder: row.sortOrder,
    })
    setNote(null)
    setError(null)
  }

  return (
    <section className="admin-section">
      <div className="admin-section-header">
        <h2 className="admin-section-title">หอเชิดชูเกียรติ</h2>
        <div className="admin-section-tools">
          <button type="button" className="admin-close-btn" onClick={sync} disabled={busy}>
            ⬇ ดึงผู้พิชิตจากกระดานอันดับ
          </button>
        </div>
      </div>
      <p className="admin-section-note">
        คนที่อยู่บนหอนี้จะมีป้ายและรูปปั้นของตัวเองในห้องจัดแสดงที่เดินดูได้ (ปุ่ม 🏛 มุมบนขวา)
        ใส่ได้ทั้งคนที่มีบัญชีในเกมและคนที่ไม่มี — กรอกแค่ชื่อก็พอ ที่เหลือเว้นว่างได้
        ปุ่ม "ดึงผู้พิชิต" จะเอาทุกคนที่เล่นจบเกมแล้วเข้าหอให้อัตโนมัติ โดยไม่ทับคำยกย่องที่เขียนไว้เอง
        ตอนนี้หอมีที่ตั้งป้าย {EXHIBIT_SLOTS.length} ที่ ใช้ไปแล้ว {rows.length} ที่
      </p>

      {error && <p className="admin-error">{error}</p>}
      {note && <p className="admin-summary">{note}</p>}

      <div className="hall-editor-form">
        <label>
          ชื่อผู้ได้รับเกียรติ *
          <input
            value={draft.displayName}
            onChange={(e) => set({ displayName: e.target.value })}
            placeholder="เช่น ธีรภัทร มนต์..."
          />
        </label>
        <label>
          ชื่อตัวละครในเกม
          <input
            value={draft.characterName ?? ''}
            onChange={(e) => set({ characterName: e.target.value })}
            placeholder="เช่น Seraphi"
          />
        </label>
        <label>
          ตำแหน่งบนป้าย
          <input
            value={draft.title ?? ''}
            onChange={(e) => set({ title: e.target.value })}
            placeholder="เช่น ผู้พิชิตคนแรก"
          />
        </label>
        <label>
          อาชีพของรูปปั้น
          <select
            value={draft.characterClass ?? ''}
            onChange={(e) => set({ characterClass: (e.target.value || null) as HonoreeDraft['characterClass'] })}
          >
            <option value="">— ไม่ระบุ (ใช้นักรบ) —</option>
            {CHARACTER_CLASS_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          เพศของรูปปั้น
          <select
            value={draft.gender ?? ''}
            onChange={(e) => set({ gender: (e.target.value || null) as HonoreeDraft['gender'] })}
          >
            <option value="">— ไม่ระบุ (ใช้ชาย) —</option>
            {GENDER_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          จำนวนมอนสเตอร์ที่กำจัด
          <input
            type="number"
            min={0}
            value={draft.monstersDefeated ?? ''}
            onChange={(e) =>
              set({ monstersDefeated: e.target.value === '' ? null : Number(e.target.value) })
            }
          />
        </label>
        <label>
          สีผิว (hex)
          <input
            value={draft.skinColor ?? ''}
            onChange={(e) => set({ skinColor: e.target.value })}
            placeholder="#e8b98a"
          />
        </label>
        <label>
          สีชุด (hex)
          <input
            value={draft.shirtColor ?? ''}
            onChange={(e) => set({ shirtColor: e.target.value })}
            placeholder="เว้นว่าง = สีเดิมของอาชีพ"
          />
        </label>
        <label>
          ลำดับการจัดวาง (น้อยมาก่อน)
          <input
            type="number"
            value={draft.sortOrder ?? 0}
            onChange={(e) => set({ sortOrder: Number(e.target.value) })}
          />
        </label>
        <label className="hall-editor-wide">
          คำยกย่อง
          <textarea
            rows={3}
            value={draft.tribute ?? ''}
            onChange={(e) => set({ tribute: e.target.value })}
            placeholder="ข้อความที่จะขึ้นตอนคลิกดูป้าย"
          />
        </label>
        <div className="hall-editor-actions">
          <button type="button" className="profile-save-btn" onClick={submit} disabled={busy}>
            {draft.id ? 'บันทึกการแก้ไข' : 'เพิ่มเข้าหอ'}
          </button>
          {draft.id && (
            <button type="button" className="accessory-btn" onClick={() => setDraft(EMPTY)} disabled={busy}>
              ยกเลิกการแก้ไข
            </button>
          )}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="admin-section-note">ยังไม่มีใครอยู่บนหอนี้</p>
      ) : (
        <ul className="hall-editor-list">
          {rows.map((row, i) => (
            <li key={row.id} className="hall-editor-row">
              <span className="hall-editor-rank">{i + 1}</span>
              <span className="hall-editor-name">
                {row.displayName}
                {row.title && <small> · {row.title}</small>}
                {i >= EXHIBIT_SLOTS.length && <small className="hall-editor-overflow"> · ยังไม่มีที่ตั้ง</small>}
              </span>
              <span className="hall-editor-row-tools">
                <button type="button" className="accessory-btn" onClick={() => edit(row)} disabled={busy}>
                  แก้ไข
                </button>
                <button type="button" className="admin-reset-btn" onClick={() => remove(row)} disabled={busy}>
                  ลบ
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
