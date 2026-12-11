/*
 * Taken / To-do's (Tasks.kt): eenmalige taken, alleen in Dag en alleen voor vandaag. Tik op het rondje = afvinken,
 * tik op de tekst = bewerken, vegen → bewerken, ← verwijderen, lang indrukken = slepen (dat regelt Dag via [row]).
 * Elke nieuwe dag gaan de taken van eerdere dagen naar het Archief (Db.archiveTasks); daar kun je ze terugzetten.
 */
import type { ComponentChildren, VNode } from 'preact'
import { useState } from 'preact/hooks'
import { AppStore, Ui } from '../state'
import { TASK_MAX, DayFonts } from '../core/model'
import type { Task } from '../core/model'
import { tr } from '../core/i18n'
import { today, Days } from '../core/dates'
import { taskProblemText } from '../core/labels'
import { ARCHIVE, Btn, DayTokens, FoldHeader, PlusMark, SvgPaths, SwipeCard, TextField, TimeField, TRASH, UNARCHIVE, dayFontFamily, pickDate } from '../ui'
import type { DragHandle } from '../ui'
import { CheckCard, useTodayCss } from './today-card'

/**
 * Het blok Taken: kop (lang indrukken = heel blok verslepen) met rechts het plusje, de actieve taken, het invoerveld voor een
 * nieuwe taak en onderaan het Archief. [row] wikkelt elke actieve taak in de sleepbare buitenkant/binnenlaag van Dag.
 */
export function TasksSection({ tasks, date, headerHandle, headerExtra, row }: {
  tasks: Task[]; date: string; headerHandle?: DragHandle; headerExtra?: ComponentChildren
  row: (task: Task, i: number, child: VNode) => VNode }) {
  const db = AppStore.db; const now = today()
  const canCheck = date === now        // 5.8: een to-do voor later kun je pas op die dag afvinken
  const open = db.settings.tasksOpen
  const doneCount = tasks.filter(t => t.done).length
  const edit = Ui.taskEdit
  const move = (t: Task, to: number) => { db.moveTask(t.id, to); Ui.commit() }
  const loose = tasks.filter(t => t.dueTime == null)
  return (
    <>
      {/* 5.6: het plusje staat er ook als Taken is ingeklapt; tikken klapt dan open en begint een nieuwe taak */}
      <FoldHeader title={tr('tasks_title')} badge={`${doneCount}/${tasks.length}`} badgeDesc={tr('0_of_1_done', doneCount, tasks.length)} open={open} handle={headerHandle}
        onToggle={() => { db.settings.tasksOpen = !open; if (open) Ui.taskEdit = null; Ui.commit() }}
        trailing={<span style={{ paddingRight: 8, flex: '0 0 auto' }}><AddTaskButton onClick={() => { if (!db.settings.tasksOpen) { db.settings.tasksOpen = true; Ui.commit() }; Ui.taskEdit = 'new' }} /></span>} />
      {headerExtra}
      {open && tasks.map((task, i) => (
        edit === task.id ? <TaskEditor key={task.id} task={task} date={date} /> : row(task, i, (
          // 5.6.2: de ruimte eronder staat buiten de veegkaart, zodat Bewerken/Verwijderen precies even hoog zijn als het blokje
          <div style={{ paddingBottom: 6 }}>
            <SwipeCard onEdit={() => { Ui.taskEdit = task.id }} onDelete={() => deleteTask(task)} deleteLabel={tr('delete_to_do_0', task.text)}>
              <CheckCard name={task.text} done={task.done} canCheck={canCheck} style="task" onNameClick={() => { Ui.taskEdit = task.id }} nameLabel={tr('edit')}
                onToggle={() => db.toggleTask(task.id, now)} onToggled={() => Ui.commit()} middle={<TaskTime task={task} />} />
            </SwipeCard>
            {task.dueTime == null && loose.indexOf(task) > 0 && <button type="button" class="sr" onClick={() => move(task, loose.indexOf(task) - 1)}>{tr('move_up') + ': ' + task.text}</button>}
            {task.dueTime == null && loose.indexOf(task) < loose.length - 1 && <button type="button" class="sr" onClick={() => move(task, loose.indexOf(task) + 1)}>{tr('move_down') + ': ' + task.text}</button>}
          </div>
        ))
      ))}
      {open && edit === 'new' && <TaskEditor key="new" task={null} date={date} />}
      {open && date === now && <Archive now={now} />}
    </>
  )
}

/** Archief: kop met alleen een icoon (de schermlezer zegt de naam) en het aantal; standaard dicht, nieuwste bovenaan. */
function Archive({ now }: { now: string }) {
  const db = AppStore.db; const archived = db.archivedTasks()
  if (archived.length === 0) return null
  const aOpen = db.settings.archiveOpen
  return (
    <>
      <FoldHeader title={tr('tasks_archive')} badge={`${archived.length}`} open={aOpen} icon={ARCHIVE} style={{ paddingTop: 8 }}
        onToggle={() => { db.settings.archiveOpen = !aOpen; Ui.commit() }} />
      {aOpen && archived.map(t => <ArchivedRow key={'a:' + t.id} task={t} now={now} />)}
    </>
  )
}

/** Alleen een plusje (Hindeloopen-blauw, zonder cirkel); tikvlak zo groot als het vinkrondje eronder. */
function AddTaskButton({ onClick }: { onClick: () => void }) {
  const t = DayTokens.of(AppStore.db.settings.dayView)
  return (
    <button type="button" class="iconbtn" style={{ width: t.touch, height: t.touch }} aria-label={tr('add_to_do')} onClick={onClick}>
      <PlusMark size={20} stroke={2.6} color="var(--acc)" />
    </button>
  )
}

/** Archiefregel: zelfde vinkstijl (alleen tonen), gedaan = doorgestreept en lichter, met een klein icoon om terug te zetten. */
function ArchivedRow({ task, now }: { task: Task; now: string }) {
  const db = AppStore.db
  return (
    <div style={{ paddingBottom: 6 }}>
      <CheckCard name={task.text} done={task.done} canCheck={false} style="archived" onToggle={null} middle={<>
        <TaskTime task={task} />
        <button type="button" class="iconbtn" aria-label={tr('restore_0_to_today', task.text)}
          onClick={() => { db.reactivateTask(task.id, now); Ui.commit(); Ui.fb = tr('0_is_back_in_to_do', task.text) }}>
          <SvgPaths paths={UNARCHIVE} size={22} color="var(--chip-text)" stroke={1.8} />
        </button>
      </>} />
    </div>
  )
}

/**
 * Invoer of bewerken op de plek van de taak: tekstveld (met microfoon en, bij bewerken, prullenbak in het veld), Opslaan en Annuleren.
 * Het veld krijgt meteen focus; veld en knoppen blijven boven het toetsenbord in beeld.
 */
/** Briefing 5: zo lang blijft "Gepland voor …" minstens staan. */
export const TODO_TOAST_MS = 5000

function TaskEditor({ task, date }: { task: Task | null; date: string }) {
  useTodayCss()
  const db = AppStore.db; const now = today(); const lang = db.lang
  const [text, setText] = useState(task?.text ?? ''); const [error, setError] = useState<string | null>(null)
  // 5.8: optionele tijd en de dag (vandaag of later); bij bewerken de huidige waarden
  const [time, setTime] = useState<string | null>(task?.dueTime ?? null)
  const [day, setDay] = useState<string>(task?.day ?? (date >= now ? date : now))
  const d = DayTokens.of(db.settings.dayView)
  const save = () => {
    const problem = AppStore.dbRaw.taskProblem(text, task?.id ?? null, day)
    if (problem != null) { setError(taskProblemText(problem)); return }
    if (task == null) AppStore.dbRaw.addTask(text, day, time)
    else { AppStore.dbRaw.editTask(task.id, text); AppStore.dbRaw.setTaskTime(task.id, time); if (task.active) AppStore.dbRaw.setTaskDay(task.id, day, now) }
    Ui.taskEdit = null; Ui.commit()
    // briefing 5: gepland voor een andere dag: melding met de datum en "Bekijk" (zet Dag op die dag); minstens 4 s
    if (day !== date) void Ui.toast(tr('todo_planned_for', Days.longLabel(day, now, lang)), tr('todo_view'), TODO_TOAST_MS).then(acted => { if (acted) { Ui.day = day; Ui.commit() } })
  }
  const label = task == null ? tr('new_to_do') : tr('edit_to_do')
  return (
    <div class="taskedit" style={{ paddingBottom: 6, ['--te-font' as string]: dayFontFamily(db.settings.dayFont),
      ['--te-size' as string]: d.taskSp * DayFonts.scale(db.settings.dayFont) + 'px', ['--te-label' as string]: d.labelSp + 'px' }}>
      <TextField value={text} onValue={v => { setText(v); setError(null) }} max={TASK_MAX} label={label} mic={label} autoFocus focusMargin={120}
        capitalize="sentences" enterKey="done" onEnter={save} testId="taak-veld"
        trailing={task == null ? undefined : (
          <button type="button" class="iconbtn" aria-label={tr('delete_to_do')} onPointerDown={e => e.preventDefault()} onClick={() => deleteTask(task)}>
            <SvgPaths paths={TRASH} size={22} color="var(--remove)" />
          </button>
        )} />
      {error != null && <div role="alert" style={{ color: 'var(--remove)', fontSize: 13, lineHeight: '18px', padding: '2px 0 0 4px' }}>{error}</div>}
      <div class="row taskedit-when" style={{ paddingTop: 6, gap: 12, flexWrap: 'wrap' }} data-testid="taak-wanneer">
        <TimeField label={tr('time')} value={time} clearable onPick={setTime} />
        {(task == null || task.active) && (
          <div class="row">
            <span style={{ fontSize: 14, paddingRight: 6 }}>{tr('task_day')}</span>
            <button type="button" class="timefield" data-testid="taak-dag" aria-label={tr('task_day') + ' ' + Days.spoken(day, lang) + tr('choose_date_2')}
              onClick={e => pickDate(day, k => { if (k < now) Ui.fb = tr('task_day_past'); else setDay(k) }, e.currentTarget as Element)}>{Days.label(day, now, lang)}</button>
          </div>
        )}
      </div>
      <div class="row" style={{ paddingTop: 6, gap: 8 }}>
        <Btn text={'✓  ' + tr('save')} primary enabled={text.trim() !== ''} onClick={save} />
        <Btn text={tr('cancel')} onClick={() => { Ui.taskEdit = null }} />
      </div>
    </div>
  )
}

/** 5.8: de tijd van een to-do, rechts in de rij, in de opmaak van de to-do-tekst (geen habit-stijl). */
function TaskTime({ task }: { task: Task }) {
  const s = AppStore.db.settings; const d = DayTokens.of(s.dayView)
  if (task.dueTime == null) return null
  return <span class="tasktime" data-testid="taak-tijd" style={{ fontSize: d.taskSp * DayFonts.scale(s.dayFont) * 0.82, opacity: task.done ? 0.55 : 0.8 }}>{task.dueTime}</span>
}

/** Prullenbak in het bewerkveld of vegen naar links: taak direct weg (4.9: zonder melding of Ongedaan maken). */
function deleteTask(task: Task): void {
  if (AppStore.dbRaw.deleteTask(task.id) == null) return
  Ui.taskEdit = null; Ui.commit()
}
