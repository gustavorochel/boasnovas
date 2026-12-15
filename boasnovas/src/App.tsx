import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/react/daygrid'
import timeGridPlugin from '@fullcalendar/react/timegrid'
import listPlugin from '@fullcalendar/react/list'
import ptBrLocale from '@fullcalendar/react/locales/pt-br'
import type { DatesSetInfo, EventClickInfo, EventInput } from '@fullcalendar/react'
import '@fullcalendar/react/skeleton.css'
import { supabase } from './lib/supabase'
import './App.css'

type AppRole = 'admin' | 'teacher' | 'guardian' | 'student'
type UserProfile = {
  id: string
  email: string | null
  full_name: string | null
  role: AppRole
  must_change_password: boolean
  is_active: boolean
  created_at: string
}

const roleLabels: Record<AppRole, string> = {
  admin: 'Administrador',
  teacher: 'Professor(a)',
  guardian: 'Responsável',
  student: 'Aluno(a)',
}

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [checkingProfile, setCheckingProfile] = useState(false)
  const [profileMessage, setProfileMessage] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [setupCode, setSetupCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loginMode, setLoginMode] = useState<'login' | 'activate'>('login')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setCheckingSession(false)
    })

    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) {
      setProfile(null)
      setProfileMessage('')
      setCheckingProfile(false)
      return
    }

    let active = true
    const userId = session.user.id
    setCheckingProfile(true)
    setProfileMessage('')

    async function loadProfile() {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, email, full_name, role, must_change_password, is_active, created_at')
        .eq('id', userId)
        .maybeSingle()

      if (!active) return

      if (error) {
        setProfile(null)
        setProfileMessage('Não foi possível carregar o perfil. Confira se as migrations do Supabase foram aplicadas.')
      } else if (!data) {
        setProfile(null)
        setProfileMessage('Seu perfil ainda não foi criado. Peça ajuda à administração da escola.')
      } else if (!data.is_active) {
        setProfile(null)
        setMessage('Esta conta está inativada. Entre em contato com a administração da escola.')
        setCheckingProfile(false)
        await supabase.auth.signOut()
        return
      } else {
        setProfile(data as UserProfile)
      }

      setCheckingProfile(false)
    }

    void loadProfile()

    return () => {
      active = false
    }
  }, [session])

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    setSubmitting(true)

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })

    setSubmitting(false)

    if (error) setMessage('Não foi possível entrar. Confira seu e-mail e sua senha.')
  }

  async function handleFirstAccess(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')

    if (newPassword !== confirmPassword) {
      setMessage('As senhas não coincidem.')
      return
    }
    if (newPassword.length < 12) {
      setMessage('Use uma senha com pelo menos 12 caracteres.')
      return
    }

    setSubmitting(true)
    const { error: setupError } = await supabase.functions.invoke('set-first-password', {
      body: {
        email: email.trim(),
        setupCode,
        password: newPassword,
      },
    })

    if (setupError) {
      const response = await setupError.context?.json?.().catch(() => null)
      setMessage(response?.error ?? 'Não foi possível ativar a conta. Confira o e-mail e o código.')
      setSubmitting(false)
      return
    }

    const { error: loginError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password: newPassword,
    })

    setSubmitting(false)
    if (loginError) {
      setMessage('Senha definida. Entre usando seu e-mail e a nova senha.')
      setLoginMode('login')
      setPassword('')
    }
  }

  async function handleLogout() {
    setMessage('')
    const { error } = await supabase.auth.signOut()
    if (error) setMessage('Não foi possível sair. Tente novamente.')
  }

  if (checkingSession) {
    return (
      <main className="page-shell" aria-live="polite">
        <p className="loading-message">Verificando sua sessão...</p>
      </main>
    )
  }

  if (session) {
    if (checkingProfile) {
      return <main className="page-shell" aria-live="polite"><p className="loading-message">Carregando seu perfil...</p></main>
    }

    if (profile?.role === 'admin') {
      return <AdminDashboard profile={profile} onLogout={handleLogout} />
    }

    if (profile) {
      return <CalendarPage profile={profile} canEdit={profile.role === 'teacher'} />
    }

    return <main className="page-shell"><p className="next-step-note">{profileMessage}</p></main>
  }

  return (
    <main className="page-shell">
      <section className="login-card" aria-labelledby="login-title">
        <div className="brand-mark" aria-hidden="true">BN</div>
        <p className="eyebrow">PLATAFORMA BOAS NOVAS</p>
        <h1 id="login-title">{loginMode === 'login' ? 'Bem-vindo' : 'Ativar conta'}</h1>
        <p className="supporting-text">
          {loginMode === 'login'
            ? 'Entre para acessar a plataforma da escola.'
            : 'Use o código inicial entregue pela administração para definir sua senha.'}
        </p>

        {loginMode === 'login' ? (
          <form className="login-form" onSubmit={handleLogin}>
            <label htmlFor="email">E-mail</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              placeholder="voce@exemplo.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />

            <label htmlFor="password">Senha</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Digite sua senha"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />

            {message && <p className="form-message" role="alert">{message}</p>}
            <button className="primary-button" type="submit" disabled={submitting}>
              {submitting ? 'Entrando...' : 'Entrar'}
            </button>
            <button className="text-button" type="button" onClick={() => { setMessage(''); setLoginMode('activate') }}>
              Primeiro acesso? Tenho um código
            </button>
          </form>
        ) : (
          <form className="login-form" onSubmit={handleFirstAccess}>
            <label htmlFor="setup-email">E-mail cadastrado</label>
            <input
              id="setup-email"
              type="email"
              autoComplete="email"
              placeholder="voce@exemplo.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />

            <label htmlFor="setup-code">Código inicial</label>
            <input
              id="setup-code"
              autoComplete="one-time-code"
              placeholder="XXXX-XXXX-XXXX-XXXX-XXXX"
              value={setupCode}
              onChange={(event) => setSetupCode(event.target.value.toUpperCase())}
              required
            />

            <label htmlFor="new-password">Crie sua senha</label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              minLength={12}
              placeholder="Pelo menos 12 caracteres"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              required
            />

            <label htmlFor="confirm-password">Confirme a senha</label>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              minLength={12}
              placeholder="Digite a senha novamente"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
            />

            {message && <p className="form-message" role="alert">{message}</p>}
            <button className="primary-button" type="submit" disabled={submitting}>
              {submitting ? 'Ativando conta...' : 'Definir senha e entrar'}
            </button>
            <button className="text-button" type="button" onClick={() => { setMessage(''); setLoginMode('login') }}>
              Voltar para entrar
            </button>
          </form>
        )}

        <p className="login-footnote">O acesso é criado pela administração da escola.</p>
      </section>
    </main>
  )
}

type CalendarAudience = 'school' | 'students'
type EditableStudent = { id: string; full_name: string }
type CalendarSelection = {
  id: string
  title: string
  description: string | null
  eventType: 'activity' | 'task'
  start: Date | null
  end: Date | null
  allDay: boolean
  audience: CalendarAudience
  studentIds: string[]
  createdBy: string | null
}

type CalendarForm = {
  title: string
  description: string
  date: string
  startTime: string
  endTime: string
  isAllDay: boolean
  eventType: 'activity' | 'task'
  audience: CalendarAudience
  studentIds: string[]
}

function localDateInput(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function CalendarPage({ profile, canEdit }: { profile: UserProfile; canEdit: boolean }) {
  const [student, setStudent] = useState<{ id: string; full_name: string } | null>(null)
  const [studentError, setStudentError] = useState('')
  const [editableStudents, setEditableStudents] = useState<EditableStudent[]>([])
  const [dateRange, setDateRange] = useState<{ start: string; end: string } | null>(null)
  const [calendarEvents, setCalendarEvents] = useState<EventInput[]>([])
  const [loadingEvents, setLoadingEvents] = useState(false)
  const [calendarError, setCalendarError] = useState('')
  const [refreshCounter, setRefreshCounter] = useState(0)
  const [selectedEvent, setSelectedEvent] = useState<CalendarSelection | null>(null)
  const [showEditor, setShowEditor] = useState(false)
  const [editingEventId, setEditingEventId] = useState<string | null>(null)
  const [savingEvent, setSavingEvent] = useState(false)
  const [formError, setFormError] = useState('')
  const [form, setForm] = useState<CalendarForm>(() => ({
    title: '',
    description: '',
    date: localDateInput(new Date()),
    startTime: '09:00',
    endTime: '10:00',
    isAllDay: false,
    eventType: 'activity',
    audience: 'school',
    studentIds: [],
  }))

  useEffect(() => {
    if (profile.role !== 'student') return
    let active = true

    async function loadStudent() {
      const { data, error } = await supabase
        .from('students')
        .select('id, full_name')
        .eq('profile_id', profile.id)
        .maybeSingle()

      if (!active) return
      if (error) {
        setStudentError('Não foi possível carregar o cadastro do aluno.')
      } else if (!data) {
        setStudentError('O cadastro do aluno ainda não está vinculado a esta conta. Peça ajuda à administração.')
      } else {
        setStudent(data)
      }
    }

    void loadStudent()
    return () => { active = false }
  }, [profile.id])

  useEffect(() => {
    if (!canEdit) return
    let active = true

    async function loadStudents() {
      const { data, error } = await supabase
        .from('students')
        .select('id, full_name')
        .eq('is_active', true)
        .order('full_name')

      if (!active) return
      if (error) setCalendarError('Não foi possível carregar a lista de alunos.')
      else setEditableStudents(data ?? [])
    }

    void loadStudents()
    return () => { active = false }
  }, [canEdit, profile.id])

  useEffect(() => {
    if (!dateRange) return
    const range = dateRange
    let active = true
    setLoadingEvents(true)
    setCalendarError('')

    async function loadEvents() {
      const { data, error } = await supabase
        .from('events')
        .select('id, title, description, starts_at, ends_at, is_all_day, event_type, audience, created_by, event_students(student_id)')
        .gte('starts_at', range.start)
        .lt('starts_at', range.end)
        .order('starts_at', { ascending: true })

      if (!active) return
      if (error) {
        setCalendarError('Não foi possível carregar o calendário. Confira a migration do portal do aluno.')
      } else {
        setCalendarEvents((data ?? []).map((item) => ({
          id: item.id,
          title: item.title,
          start: item.starts_at,
          end: item.ends_at ?? undefined,
          allDay: item.is_all_day,
          extendedProps: { description: item.description, eventType: item.event_type, audience: item.audience, createdBy: item.created_by, studentIds: item.event_students.map((link: { student_id: string }) => link.student_id) },
        })))
      }
      setLoadingEvents(false)
    }

    void loadEvents()
    const channel = supabase
      .channel(`student-calendar-${profile.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => {
        void loadEvents()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'event_students' }, () => {
        void loadEvents()
      })
      .subscribe()

    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [profile.id, dateRange, refreshCounter])

  function handleDatesSet(info: DatesSetInfo) {
    const nextRange = { start: info.start.toISOString(), end: info.end.toISOString() }
    setDateRange((current) => current?.start === nextRange.start && current.end === nextRange.end ? current : nextRange)
  }

  function handleEventClick(info: EventClickInfo) {
    setSelectedEvent({
      id: info.event.id,
      title: info.event.title,
      description: info.event.extendedProps.description ?? null,
      eventType: info.event.extendedProps.eventType,
      start: info.event.start,
      end: info.event.end,
      allDay: info.event.allDay,
      audience: info.event.extendedProps.audience ?? 'school',
      studentIds: info.event.extendedProps.studentIds ?? [],
      createdBy: info.event.extendedProps.createdBy ?? null,
    })
  }

  function startNewEvent() {
    setEditingEventId(null)
    setForm({ title: '', description: '', date: localDateInput(new Date()), startTime: '09:00', endTime: '10:00', isAllDay: false, eventType: 'activity', audience: 'school', studentIds: [] })
    setFormError('')
    setShowEditor(true)
  }

  function startEditEvent(item: CalendarSelection) {
    setEditingEventId(item.id)
    setForm({ title: item.title, description: item.description ?? '', date: localDateInput(item.start ?? new Date()), startTime: item.start?.toTimeString().slice(0, 5) ?? '09:00', endTime: item.end?.toTimeString().slice(0, 5) ?? '10:00', isAllDay: item.allDay, eventType: item.eventType, audience: item.audience, studentIds: item.studentIds })
    setFormError('')
    setShowEditor(true)
  }

  async function saveEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    if (form.audience === 'students' && !form.studentIds.length) { setFormError('Selecione pelo menos um aluno.'); return }
    const startAt = new Date(`${form.date}T${form.isAllDay ? '00:00' : form.startTime}:00`)
    const endAt = form.isAllDay ? null : new Date(`${form.date}T${form.endTime}:00`)
    if (endAt && endAt < startAt) { setFormError('O término deve ser depois do início.'); return }
    setSavingEvent(true)
    const payload = { title: form.title.trim(), description: form.description.trim() || null, starts_at: startAt.toISOString(), ends_at: endAt?.toISOString() ?? null, is_all_day: form.isAllDay, event_type: form.eventType, audience: form.audience, created_by: profile.id }
    let eventId = editingEventId
    let saveError
    if (editingEventId) saveError = (await supabase.from('events').update(payload).eq('id', editingEventId)).error
    else {
      const result = await supabase.from('events').insert(payload).select('id').single()
      saveError = result.error
      eventId = result.data?.id ?? null
    }
    if (!saveError && eventId) {
      saveError = (await supabase.from('event_students').delete().eq('event_id', eventId)).error
      if (!saveError && form.audience === 'students') saveError = (await supabase.from('event_students').insert(form.studentIds.map((student_id) => ({ event_id: eventId, student_id })))).error
    }
    setSavingEvent(false)
    if (saveError) { setFormError('Não foi possível salvar. Verifique as permissões e tente novamente.'); return }
    setShowEditor(false)
    setSelectedEvent(null)
    setRefreshCounter((value) => value + 1)
  }

  async function deleteEvent(item: CalendarSelection) {
    if (!window.confirm(`Excluir “${item.title}”?`)) return
    const { error } = await supabase.from('events').delete().eq('id', item.id)
    if (error) setCalendarError('Não foi possível excluir esta programação.')
    else { setSelectedEvent(null); setRefreshCounter((value) => value + 1) }
  }

  return (
    <main className="student-shell">
      <section className="student-calendar-card" aria-label="Calendário de atividades e tarefas">
        <div className="student-calendar-heading">
          <div>
            <p className="eyebrow">PROGRAMAÇÃO</p>
            <h2>{student ? `Olá, ${student.full_name}` : 'Atividades e tarefas'}</h2>
          </div>
          <span className="calendar-legend"><i className="activity-dot" /> Atividade <i className="task-dot" /> Tarefa</span>
          {canEdit && <button className="primary-button" type="button" onClick={startNewEvent}>Nova programação</button>}
        </div>

        {studentError && <p className="calendar-notice" role="status">{studentError} A programação geral continua disponível.</p>}
        {loadingEvents && <p className="calendar-loading" aria-live="polite">Atualizando programação...</p>}
        {calendarError && <p className="calendar-error" role="alert">{calendarError}</p>}
        <div className="calendar-read-only">
          <FullCalendar
            plugins={[dayGridPlugin, timeGridPlugin, listPlugin]}
            initialView="dayGridMonth"
            initialDate={new Date()}
            locale={ptBrLocale}
            headerToolbar={{
              left: 'prev,next today',
              center: 'title',
              right: 'dayGridMonth,timeGridWeek,listMonth',
            }}
            headerToolbarClass="bn-calendar-toolbar"
            toolbarSectionClass={(section) => `bn-calendar-toolbar-section bn-calendar-toolbar-${section.name}`}
            toolbarTitleClass="bn-calendar-toolbar-title"
            buttonClass="bn-calendar-toolbar-button"
            buttonGroupClass="bn-calendar-toolbar-group"
            height="auto"
            events={calendarEvents}
            datesSet={handleDatesSet}
            eventClick={handleEventClick}
            eventClass={(info) => `bn-calendar-event-${info.event.extendedProps.eventType === 'task' ? 'task' : 'activity'}`}
            eventContent={(info) => (
              <div className="bn-calendar-event-content">
                {info.timeText && <span className="bn-calendar-event-time">{info.timeText}</span>}
                <span className="bn-calendar-event-title">{info.event.title}</span>
              </div>
            )}
            editable={false}
            selectable={false}
            eventStartEditable={false}
            eventDurationEditable={false}
            dayMaxEvents
            noEventsContent="Nenhuma programação para este período"
          />
        </div>
        {showEditor && canEdit && (
          <div className="calendar-modal-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setShowEditor(false) }}>
          <form className="admin-form calendar-editor" role="dialog" aria-modal="true" aria-labelledby="calendar-editor-title" onClick={(event) => event.stopPropagation()} onSubmit={(event) => void saveEvent(event)}>
            <div className="calendar-modal-heading"><h3 id="calendar-editor-title">{editingEventId ? 'Editar programação' : 'Nova programação'}</h3><button className="calendar-modal-close" type="button" aria-label="Fechar" onClick={() => setShowEditor(false)}>×</button></div>
            <label htmlFor="event-title">Título</label><input id="event-title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} maxLength={160} required />
            <label htmlFor="event-description">Descrição</label><textarea id="event-description" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} rows={3} />
            <label htmlFor="event-date">Data</label><input id="event-date" type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} required />
            <label className="calendar-check"><input type="checkbox" checked={form.isAllDay} onChange={(event) => setForm({ ...form, isAllDay: event.target.checked })} /> Dia inteiro</label>
            {!form.isAllDay && <div className="calendar-time-fields"><label>Início<input type="time" value={form.startTime} onChange={(event) => setForm({ ...form, startTime: event.target.value })} required /></label><label>Término<input type="time" value={form.endTime} onChange={(event) => setForm({ ...form, endTime: event.target.value })} required /></label></div>}
            <label htmlFor="event-type">Tipo</label><select id="event-type" value={form.eventType} onChange={(event) => setForm({ ...form, eventType: event.target.value as CalendarForm['eventType'] })}><option value="activity">Atividade</option><option value="task">Tarefa</option></select>
            <label htmlFor="event-audience">Visibilidade</label><select id="event-audience" value={form.audience} onChange={(event) => setForm({ ...form, audience: event.target.value as CalendarAudience })}><option value="school">Toda a escola</option><option value="students">Alunos selecionados</option></select>
            {form.audience === 'students' && <fieldset className="calendar-student-picker"><legend>Alunos</legend>{editableStudents.length ? editableStudents.map((item) => <label key={item.id}><input type="checkbox" checked={form.studentIds.includes(item.id)} onChange={(event) => setForm({ ...form, studentIds: event.target.checked ? [...form.studentIds, item.id] : form.studentIds.filter((id) => id !== item.id) })} /> {item.full_name}</label>) : <p>Nenhum aluno vinculado/disponível.</p>}</fieldset>}
            {formError && <p className="form-message" role="alert">{formError}</p>}
            <div className="calendar-editor-actions"><button className="primary-button" type="submit" disabled={savingEvent}>{savingEvent ? 'Salvando...' : 'Salvar'}</button><button className="secondary-button" type="button" onClick={() => setShowEditor(false)}>Cancelar</button></div>
          </form>
          </div>
        )}
        {selectedEvent && (
          <div className="calendar-modal-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setSelectedEvent(null) }}>
            <article className="calendar-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="calendar-detail-title" onClick={(event) => event.stopPropagation()}>
              <div className="calendar-modal-heading">
                <span className={`calendar-detail-type ${selectedEvent.eventType === 'task' ? 'task' : 'activity'}`}>{selectedEvent.eventType === 'task' ? 'Tarefa' : 'Atividade'}</span>
                <button className="calendar-modal-close" type="button" aria-label="Fechar" onClick={() => setSelectedEvent(null)}>×</button>
              </div>
              <h3 id="calendar-detail-title" className="calendar-detail-title">{selectedEvent.title}</h3>
              <dl className="calendar-detail-facts">
                <div><dt>Data e horário</dt><dd>{selectedEvent.start?.toLocaleDateString('pt-BR', { dateStyle: 'long' })}{selectedEvent.allDay ? ' · Dia inteiro' : selectedEvent.start ? ` · ${selectedEvent.start.toLocaleTimeString('pt-BR', { timeStyle: 'short' })}` : ''}</dd></div>
                {!selectedEvent.allDay && selectedEvent.end && <div><dt>Término</dt><dd>{selectedEvent.end.toLocaleDateString('pt-BR', { dateStyle: 'long' })} · {selectedEvent.end.toLocaleTimeString('pt-BR', { timeStyle: 'short' })}</dd></div>}
              </dl>
              <section className="calendar-detail-description"><h4>Descrição</h4><p>{selectedEvent.description || 'Nenhuma descrição foi adicionada.'}</p></section>
              <div className="calendar-detail-actions">
                {canEdit && (profile.role === 'admin' || selectedEvent.createdBy === profile.id) && <><button className="secondary-button" type="button" onClick={() => startEditEvent(selectedEvent)}>Editar</button><button className="text-button deactivate-action" type="button" onClick={() => void deleteEvent(selectedEvent)}>Excluir</button></>}
                <button className="text-button" type="button" onClick={() => setSelectedEvent(null)}>Fechar</button>
              </div>
            </article>
          </div>
        )}
      </section>
    </main>
  )
}

type AdminPage = 'admin' | 'calendar'

function AdminIcon({ name }: { name: AdminPage }) {
  if (name === 'admin') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="10" cy="7" r="4" />
        <path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5Z" />
      <path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20M8 7h8M8 10h8" />
    </svg>
  )
}

function AdminDashboard({ profile, onLogout }: { profile: UserProfile; onLogout: () => void }) {
  const [currentPage, setCurrentPage] = useState<AdminPage>('admin')
  const [users, setUsers] = useState<UserProfile[]>([])
  const [loadingUsers, setLoadingUsers] = useState(true)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<AppRole>('guardian')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState('')
  const [generatedCode, setGeneratedCode] = useState<{ email: string; code: string; expiresAt: string } | null>(null)
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null)

  async function loadUsers() {
    setLoadingUsers(true)
    const { data, error } = await supabase
      .from('profiles')
      .select('id, email, full_name, role, must_change_password, is_active, created_at')
      .order('created_at', { ascending: false })

    if (error) {
      setMessage('Não foi possível carregar os usuários. Confira a migration mais recente.')
    } else {
      setUsers((data ?? []) as UserProfile[])
    }
    setLoadingUsers(false)
  }

  useEffect(() => {
    void loadUsers()
  }, [])

  async function issueSetupCode(user: Pick<UserProfile, 'email' | 'full_name' | 'role'>) {
    if (!user.email || !user.full_name) return
    setMessage('')
    setGeneratedCode(null)
    setSubmitting(true)

    const { data, error } = await supabase.functions.invoke('admin-create-user', {
      body: { email: user.email, fullName: user.full_name, role: user.role },
    })

    setSubmitting(false)
    if (error || !data?.setupCode) {
      const response = await error?.context?.json?.().catch(() => null)
      setMessage(response?.error ?? data?.error ?? 'Não foi possível criar a conta ou gerar o código inicial.')
      return
    }

    setGeneratedCode({ email: data.email, code: data.setupCode, expiresAt: data.expiresAt })
    setMessage('Código gerado. Copie e entregue diretamente à pessoa; ele será exibido somente agora.')
    await loadUsers()
  }

  async function handleCreateUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await issueSetupCode({ email: email.trim(), full_name: name.trim(), role })
    setName('')
    setEmail('')
  }

  async function handleToggleUser(user: UserProfile) {
    const nextActive = !user.is_active
    const action = nextActive ? 'reativar' : 'inativar'
    if (!nextActive && !window.confirm(`Inativar a conta de ${user.full_name || user.email}?`)) return

    setMessage('')
    setUpdatingUserId(user.id)
    const { data, error } = await supabase.functions.invoke('admin-set-user-active', {
      body: { userId: user.id, isActive: nextActive },
    })
    setUpdatingUserId(null)

    if (error || !data?.success) {
      const response = await error?.context?.json?.().catch(() => null)
      setMessage(response?.error ?? data?.error ?? `Não foi possível ${action} a conta.`)
      return
    }

    setMessage(`Conta ${nextActive ? 'reativada' : 'inativada'} com sucesso.`)
    await loadUsers()
  }

  const pageTitles: Record<AdminPage, string> = {
    admin: 'Admin',
    calendar: 'Calendário',
  }

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark" aria-hidden="true">BN</div>
          <div>
            <strong>Boas Novas</strong>
            <span>Área administrativa</span>
          </div>
        </div>

        <p className="sidebar-section-label">GESTÃO DA ESCOLA</p>
        <nav className="admin-nav" aria-label="Menu administrativo">
          {(['admin', 'calendar'] as AdminPage[]).map((page) => (
            <button
              className={`admin-nav-item${currentPage === page ? ' active' : ''}`}
              type="button"
              key={page}
              aria-current={currentPage === page ? 'page' : undefined}
              onClick={() => setCurrentPage(page)}
            >
              <AdminIcon name={page} />
              <span>{pageTitles[page]}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <span className="sidebar-status-dot" />
          Escola de Música Boas Novas
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-header">
          <div>
            <p className="eyebrow">PLATAFORMA BOAS NOVAS</p>
            <h1>{pageTitles[currentPage]}</h1>
          </div>
          <div className="admin-account">
            <span className="admin-account-name">{profile.full_name || profile.email}</span>
            <span className="admin-role-label">Administrador</span>
            <button className="text-button" type="button" onClick={onLogout}>Sair</button>
          </div>
        </header>

      {currentPage === 'admin' ? <div className="admin-content">
        <section className="admin-card" aria-labelledby="create-user-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">NOVO ACESSO</p>
              <h2 id="create-user-title">Adicionar usuário</h2>
            </div>
          </div>
          <p className="supporting-text">
            Uma conta sem senha será criada. Você receberá um código único para entregar à pessoa, que definirá a própria senha.
          </p>

          <form className="admin-form" onSubmit={handleCreateUser}>
            <label htmlFor="new-user-name">Nome</label>
            <input id="new-user-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required />

            <label htmlFor="new-user-email">E-mail</label>
            <input id="new-user-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />

            <label htmlFor="new-user-role">Perfil</label>
            <select id="new-user-role" value={role} onChange={(event) => setRole(event.target.value as AppRole)}>
              <option value="guardian">Responsável</option>
              <option value="teacher">Professor(a)</option>
              <option value="student">Aluno(a)</option>
              <option value="admin">Administrador</option>
            </select>

            <button className="primary-button" type="submit" disabled={submitting}>
              {submitting ? 'Criando...' : 'Criar conta e gerar código'}
            </button>
          </form>

          {message && <p className={generatedCode ? 'success-message' : 'form-message'} role="status">{message}</p>}
          {generatedCode && (
            <div className="setup-code-panel">
              <p className="eyebrow">CÓDIGO INICIAL · {generatedCode.email}</p>
              <code>{generatedCode.code}</code>
              <p>Válido até {new Date(generatedCode.expiresAt).toLocaleString('pt-BR')}.</p>
              <button className="secondary-button" type="button" onClick={() => navigator.clipboard.writeText(generatedCode.code)}>
                Copiar código
              </button>
            </div>
          )}
        </section>

        <section className="admin-card users-card" aria-labelledby="users-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">ACESSOS DA ESCOLA</p>
              <h2 id="users-title">Usuários cadastrados</h2>
            </div>
            <button className="secondary-button compact-button" type="button" onClick={() => void loadUsers()} disabled={loadingUsers}>
              Atualizar
            </button>
          </div>

          {loadingUsers ? (
            <p className="loading-message">Carregando usuários...</p>
          ) : users.length === 0 ? (
            <p className="supporting-text">Nenhum usuário cadastrado.</p>
          ) : (
            <div className="user-list">
              {users.map((user) => (
                <article className="user-row" key={user.id}>
                  <div className="user-details">
                    <strong>{user.full_name || 'Sem nome'}</strong>
                    <span>{user.email || 'Sem e-mail'}</span>
                  </div>
                  <div className="user-meta">
                    <span className="role-badge">{roleLabels[user.role]}</span>
                    {!user.is_active ? (
                      <span className="inactive-label">Inativo</span>
                    ) : user.must_change_password ? (
                      <span className="pending-label">Aguardando ativação</span>
                    ) : <span className="active-label">Ativo</span>}
                    {user.must_change_password && user.is_active && (
                      <>
                        <button className="text-button" type="button" disabled={submitting} onClick={() => void issueSetupCode(user)}>
                          Gerar novo código
                        </button>
                      </>
                    )}
                    {user.id === profile.id ? (
                      <span className="self-account-label">Sua conta</span>
                    ) : (
                      <button
                        className={`text-button user-status-action${user.is_active ? ' deactivate-action' : ''}`}
                        type="button"
                        disabled={updatingUserId === user.id || submitting}
                        onClick={() => void handleToggleUser(user)}
                      >
                        {updatingUserId === user.id ? 'Atualizando...' : user.is_active ? 'Inativar usuário' : 'Reativar usuário'}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div> : <CalendarPage profile={profile} canEdit />}
      </div>
    </div>
  )
}

export default App
