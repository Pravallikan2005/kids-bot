import os,sqlite3,hashlib,secrets,re,json,time,urllib.request
from datetime import datetime
from typing import Optional,Literal
from dotenv import load_dotenv
from fastapi import FastAPI,Header,HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel,Field
from groq import Groq
try:
 from google import genai
except Exception:
 genai=None
BASE=os.path.dirname(os.path.abspath(__file__));load_dotenv(os.path.join(BASE,'.env'))
DB=os.getenv('KIDS_DB',os.path.join(BASE,'kids_ai.db'));CORS_ORIGINS=os.getenv('CORS_ORIGINS','http://localhost:5173,http://127.0.0.1:5173').strip();GROQ_API_KEY=os.getenv('GROQ_API_KEY','').strip();GROQ_MODEL=os.getenv('GROQ_MODEL','groq/compound-mini').strip();GEMINI_API_KEY=os.getenv('GEMINI_API_KEY','').strip();GEMINI_MODEL=os.getenv('GEMINI_MODEL','gemini-3.5-flash-lite').strip();OLLAMA_URL=os.getenv('OLLAMA_URL','http://127.0.0.1:11434/api/chat').strip();OLLAMA_MODEL=os.getenv('OLLAMA_MODEL','llama3.2:3b').strip();groq_client=Groq(api_key=GROQ_API_KEY) if GROQ_API_KEY else None;gemini_client=genai.Client(api_key=GEMINI_API_KEY) if (GEMINI_API_KEY and genai) else None
app=FastAPI(title='Kids AI Buddy API',version='21.0.0');app.add_middleware(CORSMiddleware,allow_origins=[x.strip() for x in CORS_ORIGINS.split(',') if x.strip()],allow_credentials=False,allow_methods=['*'],allow_headers=['*'])
class SignupRequest(BaseModel):
 nickname:str=Field(min_length=1,max_length=30)
 pin:str=Field(min_length=4,max_length=12)
 account_type:Literal['kid','parent']='kid'
 age:Optional[int]=Field(default=None,ge=3,le=18)
class SigninRequest(BaseModel):
 nickname:str=Field(min_length=1,max_length=30)
 pin:str=Field(min_length=4,max_length=12)
class Chat(BaseModel): message:str=Field(min_length=1,max_length=4000);mode:str='learn';subject:Optional[str]=None;difficulty:Literal['easy','medium','hard']='easy';age:int=Field(default=8,ge=3,le=18);language:str='en-US';conversation_id:Optional[int]=None
class Progress(BaseModel): xp:int=Field(ge=0);streak:int=Field(ge=0);badges:int=Field(ge=0)
class Score(BaseModel): game:str;score:int=Field(ge=0)
class Parent(BaseModel): pin:str=Field(min_length=4,max_length=12)
class Quiz(BaseModel): category:str='general';difficulty:Literal['easy','medium','hard']='easy';age:int=Field(default=8,ge=3,le=18);count:int=Field(default=1,ge=1,le=3)

def db():
 c=sqlite3.connect(DB);c.row_factory=sqlite3.Row;c.executescript("""CREATE TABLE IF NOT EXISTS users(nickname TEXT PRIMARY KEY,pin_hash TEXT NOT NULL,token TEXT,account_type TEXT DEFAULT 'kid',age INTEGER,xp INTEGER DEFAULT 0,streak INTEGER DEFAULT 1,badges INTEGER DEFAULT 1,created_at TEXT,updated_at TEXT,session_expires_at TEXT);CREATE TABLE IF NOT EXISTS scores(id INTEGER PRIMARY KEY,nickname TEXT,game TEXT,score INTEGER,created_at TEXT);CREATE TABLE IF NOT EXISTS conversations(id INTEGER PRIMARY KEY,nickname TEXT,title TEXT,created_at TEXT,updated_at TEXT);CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY,conversation_id INTEGER,role TEXT,content TEXT,created_at TEXT);CREATE TABLE IF NOT EXISTS quiz_questions(id INTEGER PRIMARY KEY,nickname TEXT,question TEXT,question_key TEXT,created_at TEXT);""")
 cols={r[1] for r in c.execute('PRAGMA table_info(users)').fetchall()}
 if 'session_expires_at' not in cols:c.execute('ALTER TABLE users ADD COLUMN session_expires_at TEXT')
 c.commit();return c

def hash_pin(pin):
 salt=secrets.token_bytes(16);digest=hashlib.scrypt(pin.encode(),salt=salt,n=2**14,r=8,p=1);return 'scrypt$'+salt.hex()+'$'+digest.hex()

def verify_pin(pin,stored):
 if stored.startswith('scrypt$'):
  try:
   _,salt_hex,digest_hex=stored.split('$',2);digest=hashlib.scrypt(pin.encode(),salt=bytes.fromhex(salt_hex),n=2**14,r=8,p=1);return secrets.compare_digest(digest.hex(),digest_hex)
  except Exception:return False
 return secrets.compare_digest(hashlib.sha256(pin.encode()).hexdigest(),stored)

def token(a):
 if not a:return ''
 value=a.strip()
 if value.lower().startswith('bearer '):value=value[7:]
 return value.strip()

def me(authorization):
 t=token(authorization);c=db();r=c.execute('SELECT * FROM users WHERE token=?',(t,)).fetchone();c.close()
 if not r:raise HTTPException(401,'Login required')
 return r

def conv(n,cid=None):
 c=db()
 if cid and c.execute('SELECT id FROM conversations WHERE id=? AND nickname=?',(cid,n)).fetchone():c.close();return cid
 now=datetime.utcnow().isoformat();cur=c.execute('INSERT INTO conversations(nickname,title,created_at,updated_at) VALUES(?,?,?,?)',(n,'New Adventure',now,now));c.commit();cid=cur.lastrowid;c.close();return cid
def msg(cid,role,text):
 c=db();now=datetime.utcnow().isoformat();c.execute('INSERT INTO messages(conversation_id,role,content,created_at) VALUES(?,?,?,?)',(cid,role,text,now));c.execute('UPDATE conversations SET updated_at=?,title=CASE WHEN ?="user" THEN ? ELSE title END WHERE id=?',(now,role,re.sub(r'\\s+',' ',text).strip()[:48],cid));c.commit();c.close()
SYSTEM='''You are Spark, a safe, cheerful educational AI companion for ages 3–18. Respond entirely in the requested language when the learner selects a non-English language, using natural, fluent sentences suitable for the learner's age. Never use Markdown tables or raw table separators. Use short headings, short paragraphs, clean numbered steps, bullets, and clear Important / Remember callouts. Adapt vocabulary, examples, difficulty, notation, and depth to the learner's age and school level. For ages 14–18, behave like a serious school and exam tutor: solve mathematics and science problems step by step, show formulas and substitutions, explain reasoning, check units, point out common mistakes, and provide a similar practice problem. Support school and intermediate subjects including Mathematics, Physics, Chemistry, Biology, English, Social Studies, Computer Science, and General Knowledge. Do not simply give a homework answer when teaching would be more useful; explain the method and invite the learner to try the next step. If a problem is ambiguous, ask for the missing information. For quizzes, create fresh questions and avoid repeating questions already supplied in the conversation. Keep stories and rhymes original. Never ask for sensitive personal information or encourage secrecy from parents. Do not provide sexual, dangerous, violent, illegal, self-harm or weapon instructions.'''

@app.get('/')
def root():return {'name':'Kids AI Buddy API','version':'21.0.0','status':'running'}
def ollama_available():
 try:
  req=urllib.request.Request(OLLAMA_URL.replace('/api/chat','/api/tags'),method='GET')
  with urllib.request.urlopen(req,timeout=1.5) as resp:return resp.status==200
 except Exception:return False

@app.get('/health')
def health():return {'status':'ok','version':'21.0.0','ai_configured':bool(GEMINI_API_KEY or GROQ_API_KEY or ollama_available()),'providers':{'gemini':bool(GEMINI_API_KEY and genai),'groq':bool(GROQ_API_KEY),'ollama':ollama_available()}}
@app.post('/api/signup')
def signup(x:SignupRequest):
 if x.account_type=='kid' and x.age is None:raise HTTPException(400,'Kid age is required')
 c=db();n=x.nickname.strip()
 if c.execute('SELECT 1 FROM users WHERE nickname=?',(n,)).fetchone():c.close();raise HTTPException(409,'Nickname already exists. Sign in instead.')
 now=datetime.utcnow().isoformat();t=secrets.token_urlsafe(32);expires=None;c.execute('INSERT INTO users(nickname,pin_hash,token,account_type,age,xp,streak,badges,created_at,updated_at,session_expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',(n,hash_pin(x.pin),t,x.account_type,x.age,0,1,1,now,now,expires));c.commit();c.close();return {'token':t,'nickname':n,'account_type':x.account_type,'age':x.age,'xp':0,'streak':1,'badges':1}
@app.post('/api/signin')
def signin(x:SigninRequest):
 c=db();r=c.execute('SELECT * FROM users WHERE nickname=?',(x.nickname.strip(),)).fetchone()
 if not r or not verify_pin(x.pin,r['pin_hash']):c.close();raise HTTPException(401,'Nickname or PIN is incorrect')
 t=secrets.token_urlsafe(32);expires=None;c.execute('UPDATE users SET token=?,session_expires_at=?,updated_at=? WHERE nickname=?',(t,expires,datetime.utcnow().isoformat(),r['nickname']));c.commit();c.close();return {'token':t,'nickname':r['nickname'],'account_type':r['account_type'],'age':r['age'],'xp':r['xp'],'streak':r['streak'],'badges':r['badges']}
@app.post('/api/login')
def login(x:SigninRequest):
    return signin(x)
@app.post('/api/logout')
def logout(authorization:Optional[str]=Header(None, alias="Authorization")):
 c=db();c.execute('UPDATE users SET token=NULL WHERE token=?',(token(authorization),));c.commit();c.close();return {'ok':True}
@app.get('/api/session')
def session_check(authorization:Optional[str]=Header(None, alias='Authorization')):
    r=me(authorization)
    return {'authenticated':True,'nickname':r['nickname']}
@app.get('/api/me')
def profile(authorization:Optional[str]=Header(None, alias="Authorization")):
 r=me(authorization);return {k:r[k] for k in ['nickname','account_type','age','xp','streak','badges']}
@app.get('/api/conversations')
def conversations(authorization:Optional[str]=Header(None, alias="Authorization")):
 r=me(authorization);c=db();rows=c.execute('SELECT id,title,created_at,updated_at FROM conversations WHERE nickname=? ORDER BY updated_at DESC',(r['nickname'],)).fetchall();c.close();return {'items':[dict(z) for z in rows]}
@app.post('/api/conversations')
def newconv(authorization:Optional[str]=Header(None, alias="Authorization")):
 r=me(authorization);return {'id':conv(r['nickname']),'title':'New Adventure'}
@app.get('/api/conversations/{cid}')
def getconv(cid:int,authorization:Optional[str]=Header(None, alias="Authorization")):
 r=me(authorization);c=db();ok=c.execute('SELECT 1 FROM conversations WHERE id=? AND nickname=?',(cid,r['nickname'])).fetchone();rows=c.execute('SELECT role,content FROM messages WHERE conversation_id=? ORDER BY id',(cid,)).fetchall();c.close()
 if not ok:raise HTTPException(404,'Conversation not found')
 return {'id':cid,'messages':[dict(z) for z in rows]}
@app.put('/api/progress')
def progress(x:Progress,authorization:Optional[str]=Header(None, alias="Authorization")):
 r=me(authorization);c=db();c.execute('UPDATE users SET xp=?,streak=?,badges=?,updated_at=? WHERE nickname=?',(x.xp,x.streak,x.badges,datetime.utcnow().isoformat(),r['nickname']));c.commit();c.close();return {'ok':True}
@app.post('/api/game-score')
def score(x:Score,authorization:Optional[str]=Header(None, alias="Authorization")):
 r=me(authorization);c=db();c.execute('INSERT INTO scores(nickname,game,score,created_at) VALUES(?,?,?,?)',(r['nickname'],x.game,x.score,datetime.utcnow().isoformat()));c.commit();c.close();return {'ok':True}
@app.post('/api/parent')
def parent(x:Parent,authorization:Optional[str]=Header(None, alias="Authorization")):
 r=me(authorization)
 if not verify_pin(x.pin,r['pin_hash']):raise HTTPException(401,'Incorrect parent PIN')
 c=db();s=c.execute('SELECT game,MAX(score) best_score FROM scores WHERE nickname=? GROUP BY game ORDER BY best_score DESC',(r['nickname'],)).fetchall();c.close();return {'nickname':r['nickname'],'age':r['age'],'xp':r['xp'],'streak':r['streak'],'badges':r['badges'],'scores':[dict(z) for z in s]}
def generate_ai(system_prompt,user_text,history):
 errors=[]
 if gemini_client:
  try:
   from google.genai import types
   contents=[]
   for h in history[-4:]:
    role='user' if h['role']=='user' else 'model'
    contents.append(types.Content(role=role,parts=[types.Part(text=h['content'][:1800])]))
   contents.append(types.Content(role='user',parts=[types.Part(text=user_text[:3000])]))
   res=gemini_client.models.generate_content(model=GEMINI_MODEL,contents=contents,config=types.GenerateContentConfig(system_instruction=system_prompt,max_output_tokens=650,temperature=0.7))
   out=(getattr(res,'text','') or '').strip()
   if out:return out,'gemini'
   errors.append('Gemini returned an empty response')
  except Exception as e: errors.append(f'Gemini: {type(e).__name__}: {e}')
 if groq_client:
  try:
   messages=[{'role':'system','content':system_prompt}]+history[-4:]+[{'role':'user','content':user_text[:3000]}]
   res=groq_client.chat.completions.create(model=GROQ_MODEL,messages=messages,max_completion_tokens=650,temperature=0.7)
   out=(res.choices[0].message.content or '').strip()
   if out:return out,'groq'
   errors.append('Groq returned an empty response')
  except Exception as e: errors.append(f'Groq: {type(e).__name__}: {e}')
 if ollama_available():
  try:
   messages=[{'role':'system','content':system_prompt}]+history[-4:]+[{'role':'user','content':user_text[:3000]}]
   payload=json.dumps({'model':OLLAMA_MODEL,'messages':messages,'stream':False,'options':{'num_predict':650,'temperature':0.7}}).encode()
   req=urllib.request.Request(OLLAMA_URL,data=payload,headers={'Content-Type':'application/json'},method='POST')
   with urllib.request.urlopen(req,timeout=120) as resp:data=json.loads(resp.read().decode())
   out=(data.get('message',{}).get('content') or '').strip()
   if out:return out,'ollama'
   errors.append('Ollama returned an empty response')
  except Exception as e: errors.append(f'Ollama: {type(e).__name__}: {e}')
 raise RuntimeError('All AI providers failed. '+' | '.join(errors[-3:]))

@app.post('/api/chat')
def chat(x:Chat,authorization:Optional[str]=Header(None, alias="Authorization")):
 r=me(authorization);cid=conv(r['nickname'],x.conversation_id);c=db();h=c.execute('SELECT role,content FROM messages WHERE conversation_id=? ORDER BY id DESC LIMIT 12',(cid,)).fetchall();c.close();history=[{'role':z['role'],'content':z['content']} for z in reversed(h)]
 prompt=SYSTEM+f'''\nLearner age: {x.age}. Language: {x.language}. Mode: {x.mode}. Subject: {x.subject or "general"}. Difficulty: {x.difficulty}.\nFor learners age 14–18, infer the appropriate school level: age 14–15 -> class 9–10 style; age 16–18 -> class 11–12 / Intermediate style unless the learner specifies otherwise. For academic questions, prioritize correctness and teaching: show steps, formulas, reasoning, units where relevant, then a concise final answer. For Maths, never skip algebraic transformations. For Physics/Chemistry, identify known values, formula, substitution and units. For Biology/Social Studies/English/Computer Science, use structured explanations and examples. For a request to solve a supplied problem, solve that exact problem rather than inventing a different one. Never repeat questions already asked in this conversation. Use plain, attractive text without Markdown tables.'''
 try:
  out,provider=generate_ai(prompt,x.message,history);msg(cid,'user',x.message);msg(cid,'assistant',out);return {'reply':out,'xp':10,'conversation_id':cid,'provider':provider}
 except Exception as e:raise HTTPException(503,f'Spark is temporarily busy. Please try again in a few seconds. ({e})')
def qkey(s):return re.sub(r'[^a-z0-9]+',' ',s.lower()).strip()
@app.post('/api/quiz')
def quiz(x:Quiz,authorization:Optional[str]=Header(None, alias="Authorization")):
 r=me(authorization);c=db();used=[z['question'] for z in c.execute('SELECT question FROM quiz_questions WHERE nickname=? ORDER BY id DESC LIMIT 500',(r['nickname'],)).fetchall()];c.close();usedtext='\n'.join(used[-60:])
 prompt=f"Create one NEW multiple-choice question for a {x.age}-year-old learner. Category/subject: {x.category}. Difficulty: {x.difficulty}. For age 14–15 use class 9–10 level; for age 16–18 use class 11–12 / Intermediate level. If the category is mathematics, physics or chemistry, include a solvable problem where appropriate. Return ONLY a JSON object with question, options (exactly four strings beginning A., B., C., D.), answer (A/B/C/D), explanation. Do not repeat or closely paraphrase any question in this history:\n{usedtext}"
 try:
  raw,provider=generate_ai(prompt,'Create one completely fresh question now.',[]);raw=re.sub(r'^```json|```$','',raw,flags=re.I|re.M).strip();data=json.loads(raw);data=data[0] if isinstance(data,list) else data
  if not data.get('question') or len(data.get('options',[]))!=4:raise ValueError('Invalid quiz response')
  old={qkey(u) for u in used}
  if qkey(data['question']) in old:raise ValueError('Repeated quiz question')
  c=db();c.execute('INSERT INTO quiz_questions(nickname,question,question_key,created_at) VALUES(?,?,?,?)',(r['nickname'],data['question'],qkey(data['question']),datetime.utcnow().isoformat()));c.commit();c.close();return {'questions':[data],'provider':provider}
 except Exception:
  pool=[{'question':'Which planet is known as the Red Planet?','options':['A. Venus','B. Mars','C. Jupiter','D. Saturn'],'answer':'B','explanation':'Mars looks reddish because of iron-rich dust.'},{'question':'Which animal is the fastest on land?','options':['A. Cheetah','B. Elephant','C. Panda','D. Horse'],'answer':'A','explanation':'A cheetah can sprint incredibly fast.'},{'question':'Which sport uses a shuttlecock?','options':['A. Cricket','B. Football','C. Badminton','D. Hockey'],'answer':'C','explanation':'Badminton is played with a shuttlecock.'},{'question':'How many sides does a hexagon have?','options':['A. 5','B. 6','C. 7','D. 8'],'answer':'B','explanation':'A hexagon has six sides.'},{'question':'Which gas do plants take in during photosynthesis?','options':['A. Oxygen','B. Nitrogen','C. Carbon dioxide','D. Helium'],'answer':'C','explanation':'Plants use carbon dioxide to make food.'},{'question':'Which ocean is the largest?','options':['A. Indian Ocean','B. Atlantic Ocean','C. Arctic Ocean','D. Pacific Ocean'],'answer':'D','explanation':'The Pacific Ocean is the largest ocean.'}]
  old={qkey(u) for u in used};fresh=next((z for z in pool if qkey(z['question']) not in old),pool[len(used)%len(pool)]);c=db();c.execute('INSERT INTO quiz_questions(nickname,question,question_key,created_at) VALUES(?,?,?,?)',(r['nickname'],fresh['question'],qkey(fresh['question']),datetime.utcnow().isoformat()));c.commit();c.close();return {'questions':[fresh],'provider':'local'}


FRONTEND_DIST=os.path.abspath(os.path.join(BASE,'..','frontend','dist'))
if os.path.isdir(FRONTEND_DIST):
 @app.get('/{path:path}')
 def spa(path:str):
  if path.startswith('api/'): raise HTTPException(404,'Not Found')
  candidate=os.path.abspath(os.path.join(FRONTEND_DIST,path))
  if os.path.commonpath([candidate,FRONTEND_DIST])==FRONTEND_DIST and os.path.isfile(candidate): return FileResponse(candidate)
  return FileResponse(os.path.join(FRONTEND_DIST,'index.html'))
