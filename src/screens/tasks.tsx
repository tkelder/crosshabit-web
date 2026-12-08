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
import { today } from '../core/dates'
import { taskProblemText } from '../core/labels'
import { ARCHIVE, Btn, DayTokens, FoldHeader, PlusMark, SvgPaths, SwipeCard, TextField, TRASH, UNARCHIVE, dayFontFamily } from '../ui'
import type { DragHandle } from '../ui'
import { CheckCard, useTodayCss } from './today-card'

/**
 * Het blok Taken: kop (lang indrukken = heel blok verslepen) met rechts het plusje, de actieve taken, het invoerveld voor een
 * nieuwe taak en onderaan het Archief. [row] wikkelt elke actieve taak in de sleepbare buitenkant/binnenlaag van Dag.
 */
export function TasksSection({ tasks, headerHandle, headerExtra, row }: {
  tasks: Task[]; headerHandle?: DragHandle; headerExtra?: ComponentChildren
  row: (task: Task, i: number, child: VNode) => VNode }) {
  const db = AppStore.db; const now = today()
  const open = db.settings.tasksOpen
  const doneCount = tasks.filter(t => t.done).length
  const edit = Ui.taskEdit
  const move = (t: Task, to: number) => { db.moveTask(t.id, to); Ui.commit() }
  return (
    <>
      {/* 5.6: het plusje staat er ook als Taken is ingeklapt; tikken klapt dan open en begint een nieuwe taak */}
      <FoldHeader title={tr('tasks_title')} badge={`${doneCount}/${tasks.length}`} badgeDesc={tr('0_of_1_done', doneCount, tasks.length)} open={open} handle={headerHandle}
        onToggle={() => { db.settings.tasksOpen = !open; if (open) Ui.taskEdit = null; Ui.commit() }}
        trailing={<span style={{ paddingRight: 8, flex: '0 0 auto' }}><AddTaskButton onClick={() => { if (!db.settings.tasksOpen) { db.settings.tasksOpen = true; Ui.commit() }; Ui.taskEdit = 'new' }} /></span>} />
      {headerExtra}
      {open && tasks.map((task, i) => (
        edit === task.id ? <TaskEditor key={task.id} task={task} /> : row(task, i, (
          // 5.6.2: de ruimte eronder staat buiten de veegkaart, zodat Bewerken/Verwijderen precies even hoog zijn als het blokje
          <div style={{ paddingBottom: 6 }}>
            <SwipeCard onEdit={() => { Ui.taskEdit = task.id }} onDelete={() => deleteTask(task)} deleteLabel={tr('delete_to_do_0', task.text)}>
              <CheckCard name={task.text} done={task.done} canCheck style="task" onNameClick={() => { Ui.taskEdit = task.id }} nameLabel={tr('edit')}
                onToggle={() => db.toggleTask(task.id)} onToggled={() => Ui.commit()} />
            </SwipeCard>
            {i > 0 && <button type="button" class="sr" onClick={() => move(task, i - 1)}>{tr('move_up') + ': ' + task.text}</button>}
            {i < tasks.length - 1 && <button type="button" class="sr" onClick={() => move(task, i + 1)}>{tr('move_down') + ': ' + task.text}</button>}
          </div>
        ))
      ))}
      {open && edit === 'new' && <TaskEditor key="new" task={null} />}
      {open && <Archive now={now} />}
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
      <CheckCard name={task.text} done={task.done} canCheck={false} style="archived" onToggle={null} middle={
        <button type="button" class="iconbtn" aria-label={tr('restore_0_to_today', task.text)}
          onClick={() => { db.reactivateTask(task.id, now); Ui.commit(); Ui.fb = tr('0_is_back_in_to_do', task.text) }}>
          <SvgPaths paths={UNARCHIVE} size={22} color="var(--chip-text)" stroke={1.8} />
        </button>
      } />
    </div>
  )
}

/**
 * Invoer of bewerken op de plek van de taak: tekstveld (met microfoon en, bij bewerken, prullenbak in het veld), Opslaan en Annuleren.
 * Het veld krijgt meteen focus; veld en knoppen blijven boven het toetsenbord in beeld.
 */
function TaskEditor({ task }: { task: Task | null }) {
  useTodayCss()
  const db = AppStore.db
  const [text, setText] = useState(task?.text ?? ''); const [error, setError] = useState<string | null>(null)
  const d = DayTokens.of(db.settings.dayView)
  const save = () => {
    const problem = AppStore.dbRaw.taskProblem(text, task?.id ?? null)
    if (problem != null) { setError(taskProblemText(problem)); return }
    if (task == null) AppStore.dbRaw.addTask(text, today()); else AppStore.dbRaw.editTask(task.id, text)
    Ui.taskEdit = null; Ui.commit()
  }
  const label = task == null ? tr('new_to_do') : tr('edit_to_do')
  return (
    <div class="taskedit" style={{ paddingBottom: 6, ['--te-font' as string]: dayFontFamily(db.settings.dayFont),
      ['--te-size' as string]: d.taskSp * DayFonts.scale(db.settings.dayFont) + 'px', ['--te-label' as string]: d.labelSp + 'px' }}>
      <TextField value={text} onValue={v => { setText(v); setError(null) }} max={TASK_MAX} label={label} mic={label} autoFocus focusMargin={80}
        capitalize="sentences" enterKey="done" onEnter={save} testId="taak-veld"
        trailing={task == null ? undefined : (
          <button type="button" class="iconbtn" aria-label={tr('delete_to_do')} onPointerDown={e => e.preventDefault()} onClick={() => deleteTask(task)}>
            <SvgPaths paths={TRASH} size={22} color="var(--remove)" />
          </button>
        )} />
      {error != null && <div role="alert" style={{ color: 'var(--remove)', fontSize: 13, lineHeight: '18px', padding: '2px 0 0 4px' }}>{error}</div>}
      <div class="row" style={{ paddingTop: 6, gap: 8 }}>
        <Btn text={'✓  ' + tr('save')} primary enabled={text.trim() !== ''} onClick={save} />
        <Btn text={tr('cancel')} onClick={() => { Ui.taskEdit = null }} />
      </div>
    </div>
  )
}

/** Prullenbak in het bewerkveld of vegen naar links: taak direct weg (4.9: zonder melding of Ongedaan maken). */
function deleteTask(task: Task): void {
  if (AppStore.dbRaw.deleteTask(task.id) == null) return
  Ui.taskEdit = null; Ui.commit()
}
