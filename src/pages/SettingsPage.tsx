import { ProfileSection } from '../features/auth/ProfileSection'
import { Segmented } from '../shared/ui/Segmented'
import type { ThemeMode } from '../shared/ui/theme'
import './SettingsPage.css'

const MODES = [
  { value: 'light', label: '라이트' },
  { value: 'dark', label: '다크' },
  { value: 'system', label: '시스템 설정' },
] as const

export function SettingsPage({ mode, onModeChange }: { mode: ThemeMode; onModeChange: (mode: ThemeMode) => void }) {
  return (
    <div className="settings">
      <h1>설정</h1>
      <ProfileSection />
      <section>
        <h2>색상 모드</h2>
        <Segmented label="색상 모드" options={MODES} value={mode} onChange={onModeChange} />
      </section>
    </div>
  )
}
