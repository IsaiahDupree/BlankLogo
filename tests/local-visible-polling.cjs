/* Real loopback PostgREST + disposable PostgreSQL; no hosted credentials. */
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const { execFileSync } = require('node:child_process')
const ts = require('typescript')
const { JSDOM } = require('jsdom')
const { createClient } = require('@supabase/supabase-js')
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const source = fs.readFileSync('apps/web/src/hooks/use-visible-polling.ts', 'utf8')
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
const moduleContext = { exports: {}, require, setTimeout, clearTimeout, console }
vm.runInNewContext(output, moduleContext)
const { startVisiblePolling } = moduleContext.exports

;(async () => {
  const dom = new JSDOM('', { pretendToBeVisual: true })
  const doc = dom.window.document
  const supabase = createClient(process.env.LOCAL_SUPABASE_URL, 'local-test-only-key', { auth: { autoRefreshToken: false, persistSession: false } })
  let running = 0, peak = 0, requests = 0
  const statuses = []
  const task = async () => {
    running++; peak = Math.max(peak, running); requests++
    try {
      const { data, error } = await supabase.from('bl_jobs').select('*').order('created_at', { ascending: false }).limit(10)
      if (error) throw error
      statuses.push(data[0].status)
      await wait(180) // Model a slow real request to verify serialized polling.
    } finally { running-- }
  }
  const stop = startVisiblePolling(task, 50, true, doc)
  try {
    await wait(500)
    assert.ok(requests >= 2, 'visible tab polls the real database')
    assert.equal(peak, 1, 'slow polls do not overlap')
    assert.equal(statuses[0], 'queued')
    Object.defineProperty(doc, 'visibilityState', { value: 'hidden', configurable: true })
    doc.dispatchEvent(new dom.window.Event('visibilitychange'))
    await wait(250) // Let any in-flight query finish.
    const hiddenCount = requests
    await wait(250)
    assert.equal(requests, hiddenCount, 'hidden tab starts no new polls')
    execFileSync(process.env.PSQL, ['-h', '127.0.0.1', '-p', process.env.PGPORT, '-U', 'blanklogo_test_owner', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', "UPDATE public.bl_jobs SET status='completed' WHERE id=1"], { stdio: 'ignore' })
    Object.defineProperty(doc, 'visibilityState', { value: 'visible', configurable: true })
    doc.dispatchEvent(new dom.window.Event('visibilitychange'))
    await wait(120)
    assert.ok(statuses.includes('completed'), 'returning to the tab reads the completed job')
    stop()
    await wait(250)
    const stoppedCount = requests
    await wait(200)
    assert.equal(requests, stoppedCount, 'cleanup stops future polls')
    console.log('PASS: real PostgreSQL/PostgREST query: visible polls serialize, hidden polling stops, completed job appears on return, cleanup stops timers')
  } finally { stop(); dom.window.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
