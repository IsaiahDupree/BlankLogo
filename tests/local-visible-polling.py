"""Run the polling check against disposable loopback PostgreSQL/PostgREST."""
import os, shutil, socket, subprocess, tempfile, threading, time, urllib.error, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PG = Path(os.environ.get('BL_TEST_PG_BIN', '/opt/homebrew/opt/postgresql@16/bin'))
REST = Path(os.environ.get('BL_TEST_POSTGREST', '/tmp/strategythread-postgrest-v16.6/postgrest'))
NODE_MODULES = os.environ.get('BL_TEST_NODE_PATH', '/Users/isaiahdupree/Documents/Software/APIMoney-revenue-reliability/node_modules')

def port():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0)); return s.getsockname()[1]
def run(args):
    return subprocess.run(args, check=True, capture_output=True, text=True, timeout=25, env={'PATH': os.environ['PATH'], 'LC_ALL':'C'})

with tempfile.TemporaryDirectory(prefix='blanklogo-poll-') as tmp:
    root=Path(tmp); data=root/'pg'; sock=root/'sock'; sock.mkdir(mode=0o700)
    pgport, restport=port(),port(); started=False; rest=None; proxy=None; thread=None
    try:
        run([str(PG/'initdb'),'-D',str(data),'-U','blanklogo_test_owner','-A','trust','--no-locale','--encoding=UTF8'])
        run([str(PG/'pg_ctl'),'-D',str(data),'-l',str(root/'pg.log'),'-o',f'-h 127.0.0.1 -p {pgport} -k {sock}','-w','start']); started=True
        sql="""CREATE ROLE blanklogo_test_reader NOLOGIN; GRANT blanklogo_test_reader TO blanklogo_test_owner;
        CREATE TABLE public.bl_jobs (id integer PRIMARY KEY, status text NOT NULL, created_at timestamptz NOT NULL);
        INSERT INTO public.bl_jobs VALUES (1,'queued','2026-01-01Z');
        GRANT USAGE ON SCHEMA public TO blanklogo_test_reader; GRANT SELECT ON public.bl_jobs TO blanklogo_test_reader;"""
        run([str(PG/'psql'),'-h','127.0.0.1','-p',str(pgport),'-U','blanklogo_test_owner','-d','postgres','-v','ON_ERROR_STOP=1','-c',sql])
        env={'PATH':os.environ['PATH'],'PGRST_DB_URI':f'postgres://blanklogo_test_owner@127.0.0.1:{pgport}/postgres','PGRST_DB_SCHEMAS':'public','PGRST_DB_ANON_ROLE':'blanklogo_test_reader','PGRST_SERVER_HOST':'127.0.0.1','PGRST_SERVER_PORT':str(restport)}
        rest=subprocess.Popen([str(REST)],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        for _ in range(150):
            if rest.poll() is not None: raise RuntimeError('PostgREST exited early')
            try:
                with urllib.request.urlopen(f'http://127.0.0.1:{restport}/', timeout=.3): break
            except (OSError, urllib.error.URLError): time.sleep(.1)
        else: raise RuntimeError('PostgREST did not start')
        class Proxy(BaseHTTPRequestHandler):
            def do_GET(self):
                if not self.path.startswith('/rest/v1/'): self.send_error(404); return
                try:
                    with urllib.request.urlopen(f'http://127.0.0.1:{restport}'+self.path[len('/rest/v1'):],timeout=4) as r:
                        body=r.read(); self.send_response(r.status); self.send_header('Content-Type',r.headers.get('Content-Type','application/json')); self.end_headers(); self.wfile.write(body)
                except urllib.error.HTTPError as e: self.send_response(e.code); self.end_headers(); self.wfile.write(e.read())
            def log_message(self,*args): pass
        proxy=ThreadingHTTPServer(('127.0.0.1',0),Proxy); thread=threading.Thread(target=proxy.serve_forever,daemon=True); thread.start()
        env={'PATH':os.environ['PATH'],'NODE_PATH':NODE_MODULES,'LOCAL_SUPABASE_URL':f'http://127.0.0.1:{proxy.server_port}','PSQL':str(PG/'psql'),'PGPORT':str(pgport)}
        subprocess.run(['/usr/bin/sandbox-exec','-p','(version 1)(allow default)(deny network-outbound)(allow network-outbound (remote ip "localhost:*"))',shutil.which('node'),'tests/local-visible-polling.cjs'],cwd=ROOT,env=env,check=True,timeout=15)
    finally:
        if proxy: proxy.shutdown();proxy.server_close()
        if thread: thread.join(timeout=3)
        if rest:
            rest.terminate()
            try: rest.wait(timeout=3)
            except subprocess.TimeoutExpired: rest.kill();rest.wait(timeout=3)
        if started: run([str(PG/'pg_ctl'),'-D',str(data),'-m','fast','-w','stop'])
