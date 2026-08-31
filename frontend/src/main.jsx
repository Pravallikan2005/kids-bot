import React from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const MODES = [
  ["learn","📚","Learn"],
  ["study","🎓","Study Mode"],
  ["sports","⚽","Sports"],
  ["games","🎯","Games"],
  ["arcade","🎮","Game Arcade"],
  ["stories","📖","Stories"],
  ["fun","🎨","Create"],
  ["songs","🎵","Rhymes"],
];

const SUBJECTS = [["math","➕","Math"],["physics","⚛️","Physics"],["chemistry","🧪","Chemistry"],["biology","🧬","Biology"],["science","🔬","Science"],["english","🔤","English"],["social","🌍","Social Studies"],["computer","💻","Computer Science"],["gk","🌎","GK"]];
const LANGUAGES = [
  ["en-US","English"],["hi-IN","हिन्दी"],["te-IN","తెలుగు"],["ta-IN","தமிழ்"],["kn-IN","ಕನ್ನಡ"],["ml-IN","മലയാളം"]
];
const QUICK = {
  learn:["Explain fractions","Give me a science fact","Teach me a new English word"],
  study:["Solve a maths problem step by step","Explain Newton’s laws with examples","Help me understand chemical equations"],
  sports:["Give me a cricket quiz","Teach me football rules","Sports trivia"],
  games:["Give me a fresh riddle","Play a number challenge","Word challenge"],
  arcade:["Start a fresh quiz","Science quiz","Sports quiz"],
  stories:["Tell me a space adventure","Funny animal story","Mystery story"],
  fun:["Give me a drawing idea","Creative challenge","Make a craft idea"],
  songs:["Counting rhyme","Space rhyme","Friendship rhyme"],
};

function stripMarkdown(text) {
  return String(text || "").replace(/```[\s\S]*?```/g," ").replace(/^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?\s*$/gm,"").replace(/^\s*\|/gm,"").replace(/\|/g," • ").replace(/[*_~`#>]/g,"").replace(/\s+/g," ").trim();
}
function speakableText(text) {
  return String(text || "").replace(/```[\s\S]*?```/g," ").replace(/https?:\/\/\S+/g," ").replace(/^\s*[-*#>]+\s*/gm,"").replace(/^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?\s*$/gm," ").replace(/\|/g,". ").replace(/[*_~`]/g,"").replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/gu," ").replace(/[•◆◇★☆→←↑↓✓✔]/gu," ").replace(/\s+/g," ").trim();
}
function speechChunks(text) {
  const clean=speakableText(text); if(!clean)return [];
  return clean.match(/[^.!?।॥]+[.!?।॥]?/g)?.map(x=>x.trim()).filter(Boolean)||[clean];
}
function formatAssistantText(text) {
  const clean=String(text||"").replace(/\r/g,""); const rawLines=clean.split("\n").map(x=>x.trim()).filter(Boolean); const out=[]; let list=[];
  const flush=()=>{if(!list.length)return;out.push(<ul className="pretty-list" key={`list-${out.length}`}>{list.map((item,i)=><li key={i}>{item}</li>)}</ul>);list=[];};
  rawLines.forEach((raw,idx)=>{const line=raw.replace(/\s+/g," ").trim();if(/^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?\s*$/.test(line))return;
    if(line.includes("|")){const cells=line.split("|").map(x=>x.trim()).filter(Boolean);if(cells.length>=2){flush();out.push(<div className="fact-card" key={`fact-${idx}`}><span className="fact-title">{cells[0].replace(/[*_~`#]/g,"")}</span><span>{cells.slice(1).join(" — ").replace(/[*_~`#]/g,"")}</span></div>);return;}}
    if(/^[-•*]\s+/.test(line)||/^\d+[.)]\s+/.test(line)){list.push(line.replace(/^[-•*]\s+/i,"").replace(/^\d+[.)]\s+/,"").replace(/[*_~`]/g,""));return;} flush();
    const heading=/^#{1,3}\s+/.test(line)||(/^.{2,55}:$/.test(line)&&!/[.!?]$/.test(line)); const important=/(important|remember|key point|tip|must|best part|don't forget|safety)/i.test(line); const cleanLine=line.replace(/^#{1,3}\s+/,"").replace(/[*_~`]/g,"");
    if(heading)out.push(<div className="answer-heading" key={`h-${idx}`}>{cleanLine.replace(/:$/i,"")}</div>);else if(important)out.push(<div className="answer-callout" key={`c-${idx}`}><span>⭐</span><div>{cleanLine}</div></div>);else out.push(<p key={`p-${idx}`}>{cleanLine}</p>);
  }); flush(); return out;
}

const API_BASE=(import.meta.env.VITE_API_URL||"").replace(/\/$/,"");

function App() {
  const [token,setToken] = React.useState(()=>localStorage.getItem("kab_token")||""); // Persistent until explicit Logout
  const [screen,setScreen] = React.useState(()=>localStorage.getItem("kab_token")?"home":"auth");
  const [authMode,setAuthMode] = React.useState("signup");
  const [accountType,setAccountType] = React.useState("kid");
  const [name,setName] = React.useState(()=>localStorage.getItem("kab_name")||"");
  const [age,setAge] = React.useState("");
  const [pin,setPin] = React.useState("");
  const [xp,setXp] = React.useState(0), [streak,setStreak]=React.useState(1), [badges,setBadges]=React.useState(1);
  const [mode,setMode]=React.useState("learn"), [subject,setSubject]=React.useState("math"), [difficulty,setDifficulty]=React.useState("easy");
  const [language,setLanguage]=React.useState("en-US");
  const [messages,setMessages]=React.useState([{role:"assistant",content:"Hi superstar! 🌟 I'm Spark. What shall we discover today?"}]);
  const [input,setInput]=React.useState(""), [loading,setLoading]=React.useState(false), [error,setError]=React.useState("");
  const [listening,setListening]=React.useState(false), [speechRate,setSpeechRate]=React.useState(1), [selectedVoice,setSelectedVoice]=React.useState("");
  const [speechState,setSpeechState]=React.useState("stopped"), [voices,setVoices]=React.useState([]);
  const [game,setGame]=React.useState("menu"), [gameData,setGameData]=React.useState({});
  const [drawing,setDrawing]=React.useState(false), [brush,setBrush]=React.useState(8), [brushType,setBrushType]=React.useState("brush"), [brushColor,setBrushColor]=React.useState("#735ee7");
  const [parentPin,setParentPin]=React.useState(""), [parentData,setParentData]=React.useState(null);
  const [conversations,setConversations]=React.useState([]),[conversationId,setConversationId]=React.useState(null),[quiz,setQuiz]=React.useState(null),[quizLoading,setQuizLoading]=React.useState(false);
  const canvasRef=React.useRef(null), recognitionRef=React.useRef(null), speechQueueRef=React.useRef([]), speechRunningRef=React.useRef(false);
  const [quizUsed,setQuizUsed]=React.useState(()=>{try{return JSON.parse(localStorage.getItem("kab_quiz_used")||"[]")}catch{return []}});

  React.useEffect(()=>{ if(token){loadProfile();loadConversations();} },[token]);
  React.useEffect(()=>{
    const load=()=>setVoices(window.speechSynthesis?.getVoices()||[]);
    load(); window.speechSynthesis?.addEventListener("voiceschanged",load);
    return ()=>window.speechSynthesis?.removeEventListener("voiceschanged",load);
  },[]);

  async function api(path, options={}) {
    // Always prefer the freshly persisted token. This prevents a React state
    // update from racing the first /api/me or /api/conversations request.
    const activeToken=localStorage.getItem("kab_token") || token;
    const headers={
      ...(options.body?{"Content-Type":"application/json"}:{}),
      ...(activeToken?{Authorization:`Bearer ${activeToken}`}:{})
    };
    const r=await fetch(`${API_BASE}${path}`,{...options,headers});
    const data=await r.json().catch(()=>({}));
    if(!r.ok) {
      const detail=Array.isArray(data.detail)
        ? data.detail.map(x=>x.msg||JSON.stringify(x)).join("; ")
        : (data.detail || `Request failed (${r.status})`);
      throw new Error(`${r.status}: ${detail}`);
    }
    return data;
  }

  async function loadProfile(){
    try{
      const d=await api("/api/me");
      setName(d.nickname); setAge(d.age||""); setXp(d.xp||0); setStreak(d.streak||1); setBadges(d.badges||1);
    }catch(e){
      console.error("Profile loading failed:",e.message);
      if(/(^|\D)401(\D|$)/.test(e.message) || /login required/i.test(e.message)){
        localStorage.removeItem("kab_token");
        localStorage.removeItem("kab_name");
        setToken("");
        setScreen("auth");
      }
    }
  }

  async function auth(){
    if(!name.trim() || pin.length<4){setError("Enter a nickname and a 4+ digit PIN.");return;}
    if(authMode==="signup" && accountType==="kid" && (!age || +age<3 || +age>18)){setError("For a kid account, please enter an age from 3 to 18.");return;}
    try{
      setError("");
      const d=await fetch(authMode==="signup"?"/api/signup":"/api/signin",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify(
          authMode==="signin"
            ? {nickname:name.trim(),pin}
            : {nickname:name.trim(),pin,account_type:accountType,age:accountType==="kid"?+age:null}
        )
      }).then(async r=>{const b=await r.json();if(!r.ok)throw new Error(b.detail||"Authentication failed");return b;});
      localStorage.setItem("kab_token",d.token);
      localStorage.setItem("kab_name",d.nickname);
      setToken(d.token); setName(d.nickname); setAge(d.age||""); setXp(d.xp||0); setStreak(d.streak||1); setBadges(d.badges||1);
      setPin(""); setConversationId(null); setMessages([{role:"assistant",content:"Welcome to Kids AI Buddy! 🌟 What would you like to learn or play?"}]); setScreen("home");
    }catch(e){setError(e.message);}
  }

  async function logout(){try{await api("/api/logout",{method:"POST"});}catch{} localStorage.clear();setToken("");setScreen("auth");}

  async function saveProgress(nx,nb){try{await api("/api/progress",{method:"PUT",body:JSON.stringify({xp:nx,streak,badges:nb})});}catch(e){console.error(e)}}
  function earn(n){const nx=xp+n,nb=nx>=500?3:nx>=200?2:Math.max(1,badges);setXp(nx);setBadges(nb);saveProgress(nx,nb);}

  async function loadConversations(){try{const d=await api("/api/conversations");setConversations(d.items||[]);}catch(e){console.error("Conversation history failed:",e.message)}}
  async function newChat(){try{const d=await api("/api/conversations",{method:"POST"});setConversationId(d.id);setMessages([]);setConversations(c=>[{id:d.id,title:"New Adventure"},...c]);setScreen("chat")}catch(e){setError(e.message)}}
  async function openConversation(id){try{const d=await api(`/api/conversations/${id}`);setConversationId(id);setMessages(d.messages?.length?d.messages:[{role:"assistant",content:"Welcome back! 🌟 What shall we explore?"}]);setScreen("chat")}catch(e){setError(e.message)}}
  async function generateQuiz(category="general") {
    setQuizLoading(true);setError("");setScreen("quiz");
    try{const d=await api("/api/quiz",{method:"POST",body:JSON.stringify({category,difficulty,age:+age||8,count:1})});const fresh=d?.questions?.[0];if(!fresh||!fresh.question||!Array.isArray(fresh.options))throw new Error("Quiz response was incomplete");setQuiz(fresh);const key=String(fresh.question).toLowerCase().replace(/[^a-z0-9]+/g," ").trim();const nextUsed=[...quizUsed,key].slice(-100);setQuizUsed(nextUsed);localStorage.setItem("kab_quiz_used",JSON.stringify(nextUsed));}
    catch(e){const fallback=makeLocalQuiz(category);if(fallback){setQuiz(fallback);const nextUsed=[...quizUsed,fallback.key].slice(-100);setQuizUsed(nextUsed);localStorage.setItem("kab_quiz_used",JSON.stringify(nextUsed));setError("✨ Spark is taking a tiny AI break, so here is a fresh offline challenge!");}else{setQuiz(null);setError(e.message);}}
    finally{setQuizLoading(false);}
  }
  function makeLocalQuiz(category="general") {
    const pool=[
      {question:"Which planet is known as the Red Planet?",options:["A. Venus","B. Mars","C. Jupiter","D. Saturn"],answer:"B",explanation:"Mars looks reddish because of iron-rich dust on its surface."},
      {question:"How many sides does a triangle have?",options:["A. 2","B. 3","C. 4","D. 5"],answer:"B",explanation:"A triangle has three sides and three corners."},
      {question:"Which animal is the fastest on land?",options:["A. Cheetah","B. Elephant","C. Panda","D. Horse"],answer:"A",explanation:"A cheetah can sprint extremely fast for short distances."},
      {question:"Which sport uses a shuttlecock?",options:["A. Cricket","B. Tennis","C. Badminton","D. Hockey"],answer:"C",explanation:"Badminton players hit a shuttlecock over a net."},
      {question:"What do plants use sunlight to help make?",options:["A. Food","B. Shoes","C. Water","D. Clouds"],answer:"A",explanation:"Plants use sunlight during photosynthesis to make food."},
      {question:"What is 8 + 7?",options:["A. 13","B. 14","C. 15","D. 16"],answer:"C",explanation:"8 plus 7 equals 15."},
      {question:"Which is the largest ocean on Earth?",options:["A. Atlantic","B. Indian","C. Arctic","D. Pacific"],answer:"D",explanation:"The Pacific Ocean is the largest ocean."},
      {question:"Which gas do humans need to breathe?",options:["A. Oxygen","B. Helium","C. Neon","D. Hydrogen"],answer:"A",explanation:"Humans need oxygen for normal respiration."},
      {question:"How many days are there in a week?",options:["A. 5","B. 6","C. 7","D. 8"],answer:"C",explanation:"A week has seven days."},
      {question:"Which shape has four equal sides?",options:["A. Triangle","B. Square","C. Circle","D. Oval"],answer:"B",explanation:"A square has four equal sides."},
      {question:"Which part of a plant usually absorbs water from soil?",options:["A. Flower","B. Leaf","C. Root","D. Fruit"],answer:"C",explanation:"Roots absorb water and minerals from the soil."},
      {question:"Which star is closest to Earth?",options:["A. Sirius","B. The Sun","C. Polaris","D. Vega"],answer:"B",explanation:"The Sun is our nearest star."},
      {question:"What is 6 × 4?",options:["A. 20","B. 22","C. 24","D. 26"],answer:"C",explanation:"Six groups of four make 24."},
      {question:"Which sport is played with a bat and ball and has wickets?",options:["A. Cricket","B. Football","C. Swimming","D. Boxing"],answer:"A",explanation:"Cricket uses a bat, ball and wickets."},
      {question:"Which sense do we use with our ears?",options:["A. Sight","B. Taste","C. Hearing","D. Smell"],answer:"C",explanation:"Our ears help us hear sounds."}
    ];
    const used=new Set(quizUsed);const available=pool.filter(q=>!used.has(q.question.toLowerCase().replace(/[^a-z0-9]+/g," ").trim()));const source=available.length?available:pool;const q=source[Math.floor(Math.random()*source.length)];return {...q,key:q.question.toLowerCase().replace(/[^a-z0-9]+/g," ").trim(),selected:"",result:null};
  }

  function singText(text){stopSpeech();const chunks=speechChunks(text);if(!chunks.length)return;speechQueueRef.current=chunks;speechRunningRef.current=true;speakNextChunk(true);}
  function speakNextChunk(singing=false){const chunk=speechQueueRef.current.shift();if(!chunk){speechRunningRef.current=false;setSpeechState("stopped");return;}const u=new SpeechSynthesisUtterance(chunk),v=selectedVoice?voices.find(x=>x.name===selectedVoice):voiceFor(language);if(v)u.voice=v;u.lang=v?.lang||language;u.rate=singing ? 0.82 : (mode==="stories" ? speechRate*.86 : mode==="sports" ? speechRate*1.03 : speechRate*.94);u.pitch=singing ? 1.18 : (mode==="stories" ? 0.94 : mode==="songs" ? 1.16 : 1.0);u.onstart=()=>setSpeechState("playing");u.onpause=()=>setSpeechState("paused");u.onresume=()=>setSpeechState("playing");u.onend=()=>speakNextChunk(singing);u.onerror=()=>speakNextChunk(singing);window.speechSynthesis.speak(u);}

  async function sendMessage(text=input){
    const q=text.trim(); if(!q||loading)return;
    const next=[...messages,{role:"user",content:q}];setMessages(next);setInput("");setLoading(true);setError("");
    try{
      const d=await api("/api/chat",{method:"POST",body:JSON.stringify({message:q,mode,subject:(mode==="learn"||mode==="study")?subject:null,difficulty,age:+age||8,language,conversation_id:conversationId})});
      setConversationId(d.conversation_id||conversationId);setMessages([...next,{role:"assistant",content:d.reply}]);earn(d.xp||10);loadConversations();
    }catch(e){setError(e.message);setMessages([...next,{role:"assistant",content:"⚠️ Spark couldn't answer right now. Check the error banner above."}]);}
    finally{setLoading(false);}
  }

  function openMode(m){
    setMode(m);setMessages([{role:"assistant",content:
      m==="study"?`🎓 Study Mode is ready for age ${age||8}. I can teach, solve problems step by step, give hints and create practice questions.`:
      m==="games"?"🎯 Games are quick skill challenges!":
      m==="arcade"?"🎮 Game Arcade is a quiz-and-level adventure!":
      `✨ ${m.toUpperCase()} mode is ready! What would you like to do?`}]);
    setScreen("chat");setError("");
  }

  function voiceFor(lang){const exact=voices.filter(v=>v.lang===lang);if(exact.length)return exact.find(v=>/google|microsoft|natural|neural/i.test(v.name))||exact[0];const base=lang.split("-")[0];const same=voices.filter(v=>v.lang.toLowerCase().startsWith(base.toLowerCase()));if(same.length)return same.find(v=>/google|microsoft|natural|neural/i.test(v.name))||same[0];return null;}
  function speak(text){stopSpeech();const chunks=speechChunks(text);if(!chunks.length)return;speechQueueRef.current=chunks;speechRunningRef.current=true;speakNextChunk(false);}

  function pauseSpeech(){window.speechSynthesis?.pause();setSpeechState("paused")}
  function resumeSpeech(){window.speechSynthesis?.resume();setSpeechState("playing")}
  function stopSpeech(){window.speechSynthesis?.cancel();setSpeechState("stopped")}
  function setRate(r){setSpeechRate(r); if(speechState!=="stopped")stopSpeech()}

  function startListening(){
    const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SR){setError("Voice input is not supported by this browser.");return;}
    if(listening){recognitionRef.current?.stop();return;}
    const r=new SR();r.lang=language;r.interimResults=true;r.continuous=false;
    r.onstart=()=>setListening(true);
    r.onresult=e=>{let t="";for(let i=e.resultIndex;i<e.results.length;i++)t+=e.results[i][0].transcript;setInput(t);}
    r.onerror=e=>{setListening(false);setError(`Voice input: ${e.error}`)};
    r.onend=()=>setListening(false);recognitionRef.current=r;r.start();
  }

  function initCanvas(){
    setTimeout(()=>{const c=canvasRef.current;if(!c)return;const ctx=c.getContext("2d");ctx.fillStyle="#fffdf8";ctx.fillRect(0,0,c.width,c.height);},40);
  }
  function draw(e){
    const c=canvasRef.current;if(!c)return;const r=c.getBoundingClientRect(),x=(e.clientX-r.left)*c.width/r.width,y=(e.clientY-r.top)*c.height/r.height,ctx=c.getContext("2d");
    ctx.lineCap="round";ctx.lineJoin="round";ctx.lineWidth=brush;ctx.strokeStyle=brushColor;
    if(brushType==="pencil"){ctx.globalAlpha=.8;ctx.lineWidth=Math.max(2,brush*.55)}else if(brushType==="marker"){ctx.globalAlpha=.55}else ctx.globalAlpha=1;
    ctx.beginPath();ctx.arc(x,y,ctx.lineWidth/2,0,Math.PI*2);ctx.fillStyle=brushColor;ctx.fill();
  }
  function clearCanvas(){const c=canvasRef.current;if(c){const ctx=c.getContext("2d");ctx.clearRect(0,0,c.width,c.height);ctx.fillStyle="#fffdf8";ctx.fillRect(0,0,c.width,c.height);}}
  function openDrawing(){setDrawing(true);setTimeout(initCanvas,50)}

  function startMath(){
    const a=Math.floor(Math.random()*12)+2,b=Math.floor(Math.random()*9)+2;
    setGameData({question:`${a} × ${b}`,answer:String(a*b),user:"",result:null});setGame("math");
  }
  function startQuiz(){
    const bank=[
      {q:"Which planet is called the Red Planet?",o:["A. Venus","B. Mars","C. Jupiter","D. Saturn"],a:"B"},
      {q:"Which animal is the fastest on land?",o:["A. Cheetah","B. Elephant","C. Panda","D. Horse"],a:"A"},
      {q:"How many sides does a triangle have?",o:["A. 2","B. 3","C. 4","D. 5"],a:"B"},
      {q:"Which gas do plants use for photosynthesis?",o:["A. Oxygen","B. Nitrogen","C. Carbon dioxide","D. Helium"],a:"C"},
      {q:"Which sport uses a shuttlecock?",o:["A. Tennis","B. Cricket","C. Badminton","D. Hockey"],a:"C"},
      {q:"What is 9 + 6?",o:["A. 12","B. 13","C. 14","D. 15"],a:"D"},
      {q:"Which ocean is the largest?",o:["A. Indian","B. Pacific","C. Arctic","D. Atlantic"],a:"B"},
    ];
    let q=bank[Math.floor(Math.random()*bank.length)];
    setGameData({...q,selected:"",result:null});setGame("quiz");
  }
  function startWord(){
    const words=["RAINBOW","PLANET","TIGER","OCEAN","GARDEN","ROCKET","PENCIL","SUNFLOWER"];
    const word=words[Math.floor(Math.random()*words.length)];
    setGameData({word,scrambled:word.split("").sort(()=>Math.random()-.5).join(""),user:"",result:null});setGame("word");
  }
  async function saveScore(game,score){earn(20);try{await api("/api/game-score",{method:"POST",body:JSON.stringify({game,score})})}catch{}}

  async function unlockParent(){try{const d=await api("/api/parent",{method:"POST",body:JSON.stringify({pin:parentPin})});setParentData(d);setError("")}catch(e){setError(e.message)}}

  if(screen==="auth") return <div className="auth-shell"><div className="auth-card">
    <div className="fox-big">🦊</div><h1>Kids AI Buddy</h1><div className="v15">V21 • STUDY EDITION</div><p>Learn • Play • Imagine • Grow 🌈</p>
    <div className="auth-tabs"><button className={authMode==="signup"?"on":""} onClick={()=>setAuthMode("signup")}>✨ Sign Up</button><button className={authMode==="signin"?"on":""} onClick={()=>setAuthMode("signin")}>🔐 Sign In</button></div>
    <div className="account-choice"><button className={accountType==="kid"?"on":""} onClick={()=>setAccountType("kid")}>🧒 I'm a Kid</button><button className={accountType==="parent"?"on":""} onClick={()=>setAccountType("parent")}>👨‍👩‍👧 I'm a Parent</button></div>
    <input value={name} onChange={e=>setName(e.target.value)} placeholder={accountType==="kid"?"Choose a nickname":"Parent name"}/>
    {authMode==="signup"&&accountType==="kid"&&<><label className="field-label">How old are you?</label><input type="number" min="3" max="18" value={age} onChange={e=>setAge(e.target.value)} placeholder="Age (3–18)"/></>}
    <input type="password" value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,"").slice(0,12))} placeholder="Parent PIN / account PIN (4+ digits)"/>
    <button className="primary" onClick={auth}>{authMode==="signup"?"🚀 Create Adventure":"🌟 Sign In"}</button>
    {error&&<div className="error">{error}</div>}
    <small>For a public launch, add real parental consent, secure authentication and privacy controls.</small>
  </div></div>;

  if(screen==="games") return <div className="center"><div className="game-card">
    <button className="back" onClick={()=>setScreen("home")}>← Home</button>
    {game==="menu"&&<><div className="big">🎯</div><h1>Games</h1><p>Short skill games you can replay anytime.</p><div className="game-grid">
      <button onClick={startMath}>➗ Math Dash<small>Quick calculations</small></button><button onClick={startWord}>🔤 Word Scramble<small>Unscramble words</small></button><button onClick={()=>openMode("games")}>🧩 Spark Challenge<small>Fresh AI challenges</small></button>
    </div><button className="arcade-banner" onClick={()=>{setGame("menu");setScreen("arcade")}}>🎮 Go to Game Arcade →</button></>}
    {game==="math"&&<><div className="big">➗</div><h1>Math Dash</h1><h2>{gameData.question} = ?</h2><input autoFocus value={gameData.user} onChange={e=>setGameData({...gameData,user:e.target.value})} onKeyDown={e=>e.key==="Enter"&&e.currentTarget.nextElementSibling.click()}/><button onClick={()=>{const ok=gameData.user.trim()===gameData.answer;setGameData({...gameData,result:ok?"yes":"no"});if(ok)saveScore("Math Dash",100)}}>Check ⭐</button>{gameData.result&&<div className="result">{gameData.result==="yes"?"🎉 Correct!":`🌟 Answer: ${gameData.answer}`}<button onClick={startMath}>New Question</button></div>}</>}
    {game==="word"&&<><div className="big">🔤</div><h1>Word Scramble</h1><h2>{gameData.scrambled}</h2><input autoFocus value={gameData.user} onChange={e=>setGameData({...gameData,user:e.target.value.toUpperCase()})} onKeyDown={e=>e.key==="Enter"&&e.currentTarget.nextElementSibling.click()}/><button onClick={()=>{const ok=gameData.user===gameData.word;setGameData({...gameData,result:ok?"yes":"no"});if(ok)saveScore("Word Scramble",100)}}>Check ⭐</button>{gameData.result&&<div className="result">{gameData.result==="yes"?"🎉 Amazing!":`🌟 The word was ${gameData.word}`}<button onClick={startWord}>New Word</button></div>}</>}
  </div></div>;

  if(screen==="arcade") return <div className="center"><div className="game-card arcade">
    <button className="back" onClick={()=>setScreen("home")}>← Home</button><div className="big">🎮</div><h1>Game Arcade</h1><p>Big quiz adventures with levels, choices and age-friendly challenges.</p>
    <div className="age-badge">Age {age||8} • {+age<=8?"🌱 Explorer":+age<=12?"🚀 Challenger":"🔥 Master"}</div>
    <button className="arcade-main" onClick={()=>generateQuiz("general")}>🧠 Start Quiz Adventure</button>
    <button className="arcade-main" onClick={()=>openMode("arcade")}>🤖 Ask Spark for a fresh quiz</button>
    <div className="arcade-rules"><b>Games vs Game Arcade</b><span>🎯 Games = quick skill practice.</span><span>🎮 Arcade = quiz adventures, levels and choices.</span></div>
  </div></div>;

  if(screen==="quiz") return <div className="center quiz-screen"><div className="quiz-card"><button className="back" onClick={()=>setScreen("home")}>← Home</button><div className="quiz-top"><div className="quiz-badge">🧠 Fresh Question • Age {age||8}</div><div className="quiz-note">Every question is tracked so Spark avoids repeats.</div></div>{quizLoading?<div className="quiz-loading"><div className="big">🧠</div><h1>Creating a brand-new question...</h1><p>Getting a fun challenge ready for you!</p></div>:quiz&&quiz.question&&Array.isArray(quiz.options)?<><div className="quiz-question"><span>QUESTION</span><h1>{quiz.question}</h1></div><div className="quiz-options">{quiz.options.map((o,i)=><button key={i} disabled={!!quiz.result} className={quiz.result&&o.trim()[0]===quiz.answer?"correct-option":quiz.result&&quiz.result==="wrong"&&o.trim()[0]===quiz.selected?"wrong-option":""} onClick={()=>{const l=o.trim()[0].toUpperCase();setQuiz({...quiz,selected:l,result:l===quiz.answer?"correct":"wrong"});if(l===quiz.answer)earn(20)}}><span className="option-letter">{o.trim()[0]}</span><span>{o.replace(/^[A-D][.)]\s*/i,"")}</span></button>)}</div>{quiz.result&&<div className={'quiz-result '+quiz.result}>{quiz.result==='correct'?`🎉 Correct! ${quiz.explanation||""}`:`🌟 Nice try! The correct answer is ${quiz.answer}. ${quiz.explanation||""}`}<button onClick={()=>generateQuiz("general")}>✨ Give me a NEW question</button></div>}</>:<div className="quiz-empty"><div className="big">🌟</div><h2>Let's try a fresh challenge!</h2><button onClick={()=>generateQuiz("general")}>Create Question</button></div>}{error&&<div className="error">{error}</div>}</div></div>;

  if(screen==="parent") return <div className="center"><div className="panel"><span>🔐</span><h1>Parent Zone</h1>{!parentData?<><p>Enter the parent PIN to view progress.</p><input type="password" value={parentPin} onChange={e=>setParentPin(e.target.value)}/><button onClick={unlockParent}>Unlock Dashboard</button></>:<><div className="stats"><div>⭐<b>{parentData.xp}</b><small>XP</small></div><div>🔥<b>{parentData.streak}</b><small>Streak</small></div><div>🏅<b>{parentData.badges}</b><small>Badges</small></div></div>{parentData.scores.map(s=><div className="score-row" key={s.game}><b>{s.game}</b><span>{s.best_score}</span></div>)}<button onClick={()=>setScreen("home")}>Back to Kids Mode</button></>}{error&&<div className="error">{error}</div>}</div></div>;

  return <div className="app"><header><button className="logo" onClick={()=>setScreen("home")}>🦊 <b>Kids AI Buddy</b></button><div className="top"><span>🔥 {streak}</span><span>⭐ {xp}</span><span>🏅 {badges}</span><button onClick={()=>setScreen("parent")}>👨‍👩‍👧</button><button onClick={logout}>↪</button></div></header>
  <main><aside><button className="new-chat" onClick={newChat}>＋ New Chat</button><div className="history-title">💬 Chat History</div><div className="history-list">{conversations.slice(0,12).map(c=><button className={`history-item ${conversationId===c.id?"chosen":""}`} key={c.id} onClick={()=>openConversation(c.id)}>{c.title||"Adventure"}</button>)}</div><div className="profile"><div>🦊</div><h2>Hi, {name}! 👋</h2><p>Age {age||8} • Level {Math.floor(xp/100)+1}</p><div className="level"><span style={{width:`${xp%100}%`}}/></div></div>{MODES.map(([id,e,l])=><button className={`nav ${mode===id?"active":""}`} key={id} onClick={()=>openMode(id)}>{e} {l}</button>)}<button className="nav" onClick={()=>setScreen("games")}>🎯 Games</button><button className="nav" onClick={()=>setScreen("arcade")}>🎮 Game Arcade</button><button className="nav" onClick={()=>generateQuiz("general")}>🧠 Fresh Quiz</button><button className="nav" onClick={openDrawing}>🖍️ Drawing Studio</button></aside>
  <section className="content">
  {screen==="home"?<><div className="hero"><div><small>✨ YOUR ADVENTURE HUB</small><h1>Learn. Play. Imagine. Grow!</h1><p>Spark adapts explanations, games and stories to your age and chosen language.</p><button onClick={()=>openMode("learn")}>📚 Start Learning</button><button className="light" onClick={()=>setScreen("arcade")}>🎮 Quiz Arcade</button></div><div className="hero-fox">🦊</div></div>
  <div className="lab"><h2>📚 Learning Lab</h2><p>Choose a subject, challenge level and voice language.</p><div className="chips">{SUBJECTS.map(([id,e,l])=><button className={subject===id?"sel":""} key={id} onClick={()=>setSubject(id)}>{e} {l}</button>)}</div><div className="chips">{["easy","medium","hard"].map(x=><button className={difficulty===x?"sel":""} key={x} onClick={()=>setDifficulty(x)}>{x}</button>)}</div><select value={language} onChange={e=>setLanguage(e.target.value)}>{LANGUAGES.map(x=><option key={x[0]} value={x[0]}>{x[1]}</option>)}</select><select value={selectedVoice} onChange={e=>setSelectedVoice(e.target.value)} title="Choose a voice"><option value="">Best voice</option>{voices.filter(v=>v.lang.toLowerCase().startsWith(language.split("-")[0].toLowerCase())).map(v=><option key={v.name} value={v.name}>{v.name}</option>)}</select></div>
  <div className="study-lab"><div className="study-head"><div><span className="study-kicker">🎓 SMART STUDY LAB</span><h2>Study smarter with Spark</h2><p>For ages 14–18, Spark can explain concepts, solve problems step by step, give hints, create practice questions and prepare you for exams.</p></div><div className="study-level">Age {age||8}<small>{(+age||8)>=16?"Intermediate / 11–12":"School learning"}</small></div></div><div className="chips study-subjects">{SUBJECTS.map(([id,e,l])=><button className={subject===id?"sel":""} key={id} onClick={()=>setSubject(id)}>{e} {l}</button>)}</div><div className="study-actions"><button onClick={()=>{setMode("study");sendMessage(`Teach me ${subject} at my age level. Start with the key idea, then give a simple example, common mistake, and one practice question.`)}}>📖 Learn a concept</button><button onClick={()=>{setMode("study");sendMessage(`Give me a ${difficulty} ${subject} problem suitable for my age, then wait for my answer. Do not reveal the final answer until I ask for a hint or solution.`)}}>🧩 Practice</button><button onClick={()=>{setMode("study");sendMessage(`Help me solve my ${subject} homework step by step. Ask for the exact problem if I have not provided it.`)}}>✏️ Homework help</button><button onClick={()=>generateQuiz(subject)}>📝 Subject quiz</button></div></div>
  <h2 className="section">Explore your world 🌎</h2><div className="cards">{MODES.map(([id,e,l])=><button className="card" key={id} onClick={()=>openMode(id)}><span>{e}</span><b>{l}</b><small>{id==="games"?"Skill practice":id==="arcade"?"Quiz adventures":id==="songs"?"Original rhymes":id==="stories"?"Animated story ideas":id==="sports"?"Sports challenges":id==="learn"?"Age-based lessons":id==="study"?"School & exam help":"Creative studio"}</small></button>)}</div>
  <div className="challenge"><span>🎮</span><div><b>Games and Arcade are different!</b><small>Games = quick practice. Arcade = quiz adventures with options and levels.</small></div><button onClick={()=>setScreen("arcade")}>PLAY →</button></div></>
  :<div className="chat"><div className="chat-head"><b>🟢 Spark</b><span>{mode} • Age {age||8}</span><select value={subject} onChange={e=>setSubject(e.target.value)} title="Choose a subject">{SUBJECTS.map(x=><option key={x[0]} value={x[0]}>{x[1]} {x[2]}</option>)}</select><select value={language} onChange={e=>setLanguage(e.target.value)}>{LANGUAGES.map(x=><option key={x[0]} value={x[0]}>{x[1]}</option>)}</select><select value={selectedVoice} onChange={e=>setSelectedVoice(e.target.value)} title="Choose a voice"><option value="">Best voice</option>{voices.filter(v=>v.lang.toLowerCase().startsWith(language.split("-")[0].toLowerCase())).map(v=><option key={v.name} value={v.name}>{v.name}</option>)}</select><button onClick={()=>sendMessage("Give me one creative drawing idea. Format it with a title, what to draw, 4 simple steps, colours, and one fun tip. Keep it neat and child-friendly. Do not use tables.")}>🖍️ Drawing Idea</button><button onClick={()=>setScreen("home")}>🏠 Home</button></div>{error&&<div className="error chat-error">{error}</div>}
  <div className="messages">{messages.map((m,i)=><div className={`row ${m.role}`} key={i}>{m.role==="assistant"&&<span className="mini">🦊</span>}<div className="bubble">{formatAssistantText(m.content)}{m.role==="assistant"&&<div className="speech-tools"><button onClick={()=>speak(m.content)}>▶️ Read</button><button onClick={()=>mode==="songs"?singText(speakableText(m.content)):speak(m.content)}>🎵 Sing (Free)</button><button onClick={pauseSpeech} disabled={speechState!=="playing"}>⏸ Pause</button><button onClick={resumeSpeech} disabled={speechState!=="paused"}>▶ Resume</button><button onClick={stopSpeech}>⏹ Stop</button><button onClick={()=>setRate(Math.max(.6,speechRate-.2))}>🐢</button><button onClick={()=>setRate(1)}>1x</button><button onClick={()=>setRate(Math.min(1.5,speechRate+.2))}>🐇</button></div>}</div>{m.role==="user"&&<span className="mini">🌟</span>}</div>)}{loading&&<div className="row"><span className="mini">🦊</span><div className="bubble">Spark is thinking... ✨</div></div>}</div>
  <div className="quick">{QUICK[mode].map(x=><button key={x} onClick={()=>sendMessage(x)}>{x}</button>)}</div>
  <div className={`voice-status ${listening?"active":""}`}>{listening?<><span className="pulse">🎙️</span><b>Listening...</b><span className="bars">▂▅▇▅▂</span></>:<span>🎤 Tap the mic and speak</span>}</div>
  <div className="composer"><button className={listening?"mic-on":""} onClick={startListening}>🎤</button><input value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();sendMessage()}}} placeholder="Ask Spark anything..."/><button onClick={()=>sendMessage()} disabled={loading||!input.trim()}>🚀</button></div>
  </div>}
  </section></main>
  {drawing&&<div className="overlay"><div className="draw"><button className="close" onClick={()=>setDrawing(false)}>✕</button><h1>🎨 Drawing Studio</h1><p className="drawing-subtitle">Draw freely. Use the chat's Drawing Idea button for step-by-step guidance.</p><canvas ref={canvasRef} width="900" height="560" onPointerDown={draw} onPointerMove={e=>e.buttons&&draw(e)}/><div className="draw-controls"><label>Tool<select value={brushType} onChange={e=>setBrushType(e.target.value)}><option value="brush">🖌 Brush</option><option value="pencil">✏️ Pencil</option><option value="marker">🖍 Marker</option></select></label><label>Size<input type="range" min="2" max="30" value={brush} onChange={e=>setBrush(+e.target.value)}/></label><label>Colour<input type="color" value={brushColor} onChange={e=>setBrushColor(e.target.value)}/></label><button onClick={clearCanvas}>Clear</button><button onClick={()=>{earn(20);setDrawing(false)}}>Save +20 XP ⭐</button></div></div></div>}

  </div>
}

createRoot(document.getElementById("root")).render(<App />);
