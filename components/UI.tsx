
import React, { useEffect, useRef, useState } from 'react';
import { X, Bot, Send, Search, Plus, Mic, Globe, Music, Image as ImageIcon, MessageSquare, Play, Sparkles, Loader2, AlertCircle } from 'lucide-react';
import { MemoryItem, ChatMessage, GardenConfig, InteractiveMode } from '../types';

const UI_FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1518173946687-a4c8a98039f5?q=80&w=1000&auto=format&fit=crop';

interface UIProps {
  selectedItem: MemoryItem | null;
  onClose: () => void;
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  status: 'idle' | 'thinking' | 'speaking';
  bgmPlaying: boolean;
  toggleBgm: () => void;
  isChatOpen: boolean;
  onStartChat: () => void;
  showIntro?: boolean;
  showSplash?: boolean;
  onEnterGarden?: () => void;
  isLoading?: boolean;
  isTransitioning?: boolean;
  gardenConfig: GardenConfig | null;
  onToggleLanguage: () => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  memoryCount: number;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onPlantMemory: (title: string, year: string, details: string, images: File[], audio: Blob | null) => void;
  isInteracting: boolean;
  setIsInteracting: (val: boolean) => void;
  interactiveMode: InteractiveMode;
  setInteractiveMode: (mode: InteractiveMode) => void;
  audioLevel: number;
  handTrackerStatus?: 'loading' | 'ready' | 'error';
  onManualSwipe?: () => void;
  onCompleteIntro?: () => void;
}

export const UI: React.FC<UIProps> = ({ 
    selectedItem, onClose, 
    messages, onSendMessage, status,
    bgmPlaying, toggleBgm,
    isChatOpen, onStartChat,
    showIntro, showSplash, onEnterGarden, isLoading, isTransitioning,
    gardenConfig, onToggleLanguage, videoRef,
    memoryCount, searchQuery, onSearchChange, onPlantMemory,
    isInteracting, setIsInteracting, interactiveMode, setInteractiveMode,
    audioLevel,
    handTrackerStatus = 'loading',
    onManualSwipe,
    onCompleteIntro
}) => {
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const recognitionRef = useRef<any>(null);
  const isRecognitionActive = useRef(false);
  const textAtStartOfRecording = useRef("");
  const isZh = gardenConfig?.language === 'zh';
  
  const [inputText, setInputText] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [recognitionError, setRecognitionError] = useState<string | null>(null);

  const [isPlanting, setIsPlanting] = useState(false);
  const [newMemory, setNewMemory] = useState({ title: '', date: new Date().toISOString().split('T')[0], details: '' });
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [tutorialStep, setTutorialStep] = useState<number>(0); 
  const [hasCompletedTutorial, setHasCompletedTutorial] = useState(false);

  useEffect(() => {
    if (!hasCompletedTutorial && !showIntro && !showSplash && !isTransitioning && tutorialStep === 0 && !selectedItem && !isInteracting && !isChatOpen) {
        setTutorialStep(1);
    }
  }, [showIntro, showSplash, isTransitioning, isInteracting, isChatOpen, selectedItem, hasCompletedTutorial]);

  const nextTutorial = () => {
    if (tutorialStep === 5) {
        setTutorialStep(0);
        setHasCompletedTutorial(true);
        onCompleteIntro?.();
    } else {
        setTutorialStep(prev => prev + 1);
    }
  };

  useEffect(() => {
    if (!showIntro || !videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let frameId: number;
    const render = () => {
      if (video.readyState >= 2) {
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }
        ctx.save();
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        ctx.restore();
      }
      frameId = requestAnimationFrame(render);
    };
    render();
    return () => cancelAnimationFrame(frameId);
  }, [videoRef, showIntro]);

  useEffect(() => { 
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }
  }, [messages, status]);

  // 初始化或重新创建识别引擎
  const initRecognition = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return null;

    if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch (e) {}
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true; 
    recognition.interimResults = true;
    recognition.lang = isZh ? 'zh-CN' : 'en-US';

    recognition.onstart = () => {
        isRecognitionActive.current = true;
        setIsRecording(true);
        setRecognitionError(null);
    };

    recognition.onresult = (event: any) => {
        let sessionFinalized = '';
        let sessionInterim = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
            const result = event.results[i];
            if (result.isFinal) {
                sessionFinalized += result[0].transcript;
            } else {
                sessionInterim += result[0].transcript;
            }
        }
        
        const totalTranscript = (sessionFinalized + sessionInterim).trim();
        const prefix = textAtStartOfRecording.current;
        
        if (totalTranscript || sessionFinalized) {
           setInputText(prefix + (prefix && totalTranscript ? " " : "") + totalTranscript);
        }
    };

    recognition.onerror = (event: any) => {
        console.warn('Speech recognition error:', event.error);
        if (event.error === 'network') {
            setRecognitionError(isZh ? "网络连接异常，建议检查网络或使用文字输入" : "Network error. Try checking your connection or use typing.");
            // 网络错误时强制销毁，以便下次点击重新初始化
            isRecognitionActive.current = false;
            setIsRecording(false);
            recognitionRef.current = null;
        } else if (event.error === 'not-allowed') {
            setRecognitionError(isZh ? "未获得麦克风权限" : "Microphone permission denied.");
            setIsRecording(false);
            isRecognitionActive.current = false;
        } else if (event.error !== 'no-speech') {
            setIsRecording(false);
            isRecognitionActive.current = false;
        }
    };

    recognition.onend = () => {
        isRecognitionActive.current = false;
        setIsRecording(false);
    };

    recognitionRef.current = recognition;
    return recognition;
  };

  useEffect(() => {
    initRecognition();
    return () => {
        if (recognitionRef.current) {
            try { recognitionRef.current.abort(); } catch (e) {}
        }
    };
  }, [isZh]);

  const startRecording = () => {
    setRecognitionError(null);
    
    // 如果实例不存在或已损坏，重新初始化
    let recognition = recognitionRef.current;
    if (!recognition) {
        recognition = initRecognition();
    }

    if (recognition && !isRecognitionActive.current) {
      textAtStartOfRecording.current = inputText.trim();
      try {
        recognition.start();
      } catch (e: any) {
        if (e.name === 'InvalidStateError' || e.message.includes('already started')) {
            isRecognitionActive.current = true;
            setIsRecording(true);
        } else {
            console.error("Failed to start speech recognition:", e);
            // 发生严重错误时重置
            recognitionRef.current = null;
            setIsRecording(false);
            isRecognitionActive.current = false;
        }
      }
    }
  };

  const stopRecording = () => {
    if (recognitionRef.current && isRecognitionActive.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {
        console.error("Failed to stop speech recognition:", e);
      } finally {
          isRecognitionActive.current = false;
          setIsRecording(false);
      }
    }
  };

  const handlePlantSubmit = (e: React.FormEvent) => {
    e.preventDefault(); 
    if (!newMemory.title) return;
    onPlantMemory(newMemory.title, new Date(newMemory.date).getFullYear().toString(), newMemory.details, selectedFiles, voiceBlob);
    setIsPlanting(false); 
    setNewMemory({ title: '', date: new Date().toISOString().split('T')[0], details: '' }); 
    setSelectedFiles([]); 
    setVoiceBlob(null);
  };

  if (showSplash) {
    return (
      <div className="absolute inset-0 z-[500] flex items-center justify-center bg-black">
        <div className="text-center space-y-8 max-w-lg px-6 animate-in fade-in duration-1000">
           <h2 className="text-5xl font-black text-white tracking-[0.2em] uppercase">{isZh ? "记忆花园" : "MEMORY GARDEN"}</h2>
           <p className="text-white/40 font-mono text-sm leading-relaxed italic">
             {isZh ? "在这里，每一张磁卡都承载着一段时光。" : "Here, every magnetic card carries a fragment of time."}
           </p>
           <button onClick={onEnterGarden} className="group relative px-12 py-4 pointer-events-auto overflow-hidden rounded-full transition-transform hover:scale-105">
              <div className="absolute inset-0 bg-white/10 group-hover:bg-white/20 transition-colors" />
              <span className="relative text-white font-black tracking-widest text-xs uppercase">{isZh ? "踏入花园" : "ENTER GARDEN"}</span>
           </button>
        </div>
      </div>
    );
  }

  if (isTransitioning) return null;

  if (showIntro) {
    return (
      <div className="absolute inset-0 z-[500] pointer-events-none p-10 flex flex-col justify-between">
        <div className="w-full flex justify-between items-start">
          <div className="bg-black/60 backdrop-blur-xl p-8 rounded-[40px] border border-white/10 max-w-sm pointer-events-auto shadow-2xl animate-in slide-in-from-left-10 duration-700">
             <div className="flex items-center gap-4 mb-5">
                <div className="w-12 h-12 rounded-full bg-blue-600 flex items-center justify-center shadow-lg">
                   <Bot className="text-white w-7 h-7" />
                </div>
                <div>
                  <h3 className="text-white font-black tracking-widest text-sm uppercase">GUIDE LIN</h3>
                  <p className="text-blue-400 font-mono text-[9px] uppercase tracking-widest">Protocol Active</p>
                </div>
             </div>
             <p className="text-white/80 text-sm leading-relaxed font-medium">
               {isZh ? "你好，我是引导者林。这片花园由你的记忆编织而成。请捏合手指以拿起卡片并刷卡。" : "Hello, I am Guide Lin. This garden is woven from your memories. Please pick up the 'Magnetic Card'—it is the key to this space."}
             </p>

             <div className="mt-6 pt-6 border-t border-white/5 flex items-center gap-3">
                {handTrackerStatus === 'loading' && (
                    <div className="flex items-center gap-2">
                        <Loader2 className="w-3 h-3 text-blue-400 animate-spin" />
                        <span className="text-[9px] text-white/40 font-black tracking-widest uppercase">{isZh ? "正在加载视觉模型..." : "LOADING VISION MODEL..."}</span>
                    </div>
                )}
                {handTrackerStatus === 'ready' && (
                    <div className="flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]" />
                        <span className="text-[9px] text-green-400/80 font-black tracking-widest uppercase">{isZh ? "手势引擎就绪" : "GESTURE ENGINE READY"}</span>
                    </div>
                )}
                {handTrackerStatus === 'error' && (
                    <div className="flex items-center gap-2">
                        <AlertCircle className="w-3 h-3 text-red-400" />
                        <span className="text-[9px] text-red-400/80 font-black tracking-widest uppercase">{isZh ? "手势引擎异常" : "GESTURE ENGINE ERROR"}</span>
                    </div>
                )}
             </div>
          </div>

          <div className="flex flex-col items-end gap-6 pointer-events-auto">
            <button onClick={onToggleLanguage} className="bg-white/10 backdrop-blur-md px-6 py-3 rounded-full border border-white/10 text-white/80 hover:bg-white/20 transition-all flex items-center gap-3">
               <Globe className="w-4 h-4" />
               <span className="text-[10px] font-black uppercase tracking-widest">{isZh ? "English" : "中文"}</span>
            </button>
            <div className="bg-black/80 backdrop-blur-3xl p-1.5 rounded-[40px] border border-white/10 overflow-hidden shadow-2xl w-[260px]">
                <div className="aspect-[4/3] rounded-[34px] overflow-hidden bg-black relative">
                    <canvas ref={canvasRef} className="w-full h-full object-cover opacity-90" />
                    <div className="absolute inset-0 tech-scanline opacity-30" />
                </div>
                <div className="py-4 text-center">
                    <p className="text-blue-400 text-[9px] font-black tracking-[0.4em] uppercase">{isZh ? "等待验证" : "AWAITING VERIFICATION"}</p>
                </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center gap-4 mb-10">
           <div className="bg-white/10 backdrop-blur-2xl px-12 py-5 rounded-full border border-white/10 shadow-2xl">
              <p className="text-white text-sm font-black tracking-[0.2em] uppercase text-center">
                {isZh ? "请捏合手指以拿起卡片并刷卡" : "PINCH TO PICK UP AND SWIPE THE CARD"}
              </p>
           </div>
           
           <button 
             onClick={onManualSwipe}
             className="pointer-events-auto text-[10px] text-white/30 hover:text-white/60 font-black tracking-[0.3em] uppercase transition-colors underline decoration-white/20 underline-offset-4"
           >
             {isZh ? "手势识别不可用？手动验证" : "GESTURE NOT WORKING? MANUAL VERIFY"}
           </button>
        </div>
      </div>
    );
  }

  if (isChatOpen) {
    return (
      <div className="absolute inset-0 z-[600] pointer-events-none flex flex-col bg-black/40 backdrop-blur-xl animate-in fade-in duration-500">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-0 -left-1/4 w-full h-full bg-blue-500/5 rounded-full blur-[120px]" />
          <div className="absolute bottom-0 -right-1/4 w-full h-full bg-purple-500/5 rounded-full blur-[120px]" />
        </div>

        <div className="w-full px-12 py-8 flex justify-between items-center relative z-10 pointer-events-auto">
          <div className="flex items-center gap-6">
             <div className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center border border-white/20 shadow-xl overflow-hidden relative">
                <Bot className="text-white/80 w-8 h-8 relative z-10" />
                {status === 'speaking' && <div className="absolute inset-0 bg-blue-500/20 animate-pulse" />}
             </div>
             <div>
                <h2 className="text-white font-black tracking-widest text-lg uppercase">{isZh ? "林" : "LIN"}</h2>
                <div className="flex items-center gap-2">
                  <div className={`w-1.5 h-1.5 rounded-full ${status === 'idle' ? 'bg-green-400' : 'bg-blue-400 animate-ping'}`} />
                  <span className="text-[10px] text-white/40 font-black tracking-widest uppercase">{status === 'thinking' ? (isZh ? '正在感应' : 'SENSING') : (isZh ? '在线' : 'ONLINE')}</span>
                </div>
             </div>
          </div>
          <button onClick={onClose} className="p-4 bg-white/5 hover:bg-white/15 backdrop-blur-2xl rounded-full border border-white/10 text-white/50 transition-all active:scale-95">
            <X className="w-6 h-6" />
          </button>
        </div>

        <div ref={scrollRef} className="flex-1 w-full max-w-3xl mx-auto overflow-y-auto custom-scrollbar px-6 py-12 flex flex-col gap-8 pointer-events-auto">
          {messages.map((msg, idx) => (
            <div key={msg.id} className={`flex w-full animate-in fade-in slide-in-from-bottom-4 duration-500 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`} style={{ animationDelay: `${idx * 50}ms` }}>
              <div className={`max-w-[85%] px-6 py-4 rounded-[32px] shadow-2xl relative ${msg.role === 'user' ? 'bg-blue-600/20 text-white border border-blue-500/30 rounded-tr-sm' : 'bg-white/10 text-white/90 border border-white/10 rounded-tl-sm'}`}>
                <p className="text-lg md:text-xl font-light leading-relaxed">{msg.text}</p>
                <div className={`absolute -inset-1 rounded-[34px] -z-10 blur-xl opacity-5 ${msg.role === 'user' ? 'bg-blue-400' : 'bg-white'}`} />
              </div>
            </div>
          ))}
          {status === 'thinking' && (
            <div className="flex items-center gap-3 bg-white/5 backdrop-blur-md px-6 py-3 rounded-full border border-white/10 w-fit animate-pulse">
              <Sparkles className="w-4 h-4 text-blue-400" />
              <span className="text-[10px] text-white/40 font-black tracking-widest uppercase">{isZh ? "正在共鸣..." : "RESONATING..."}</span>
            </div>
          )}
        </div>

        <div className="w-full max-w-4xl mx-auto px-8 py-12 pointer-events-auto relative z-20">
          <div className="flex flex-col gap-4">
            {recognitionError && (
              <div className="mx-auto flex items-center gap-2 bg-red-500/20 border border-red-500/40 px-4 py-2 rounded-full text-red-200 text-xs font-medium animate-in fade-in slide-in-from-bottom-2">
                <AlertCircle className="w-4 h-4" />
                {recognitionError}
              </div>
            )}
            <div className="flex items-center gap-6 group">
                <div className="relative">
                    <div className="absolute inset-0 rounded-full bg-blue-500/30 blur-2xl transition-transform duration-75" style={{ transform: `scale(${1 + audioLevel * 2.5})`, opacity: isRecording ? 0.8 : 0 }} />
                    <button onMouseDown={startRecording} onMouseUp={stopRecording} onMouseLeave={stopRecording} onTouchStart={startRecording} onTouchEnd={stopRecording} className={`relative z-10 w-20 h-20 rounded-full border transition-all duration-300 flex items-center justify-center shadow-2xl ${isRecording ? 'bg-blue-600 border-blue-400 scale-110' : 'bg-white/5 border-white/20 hover:border-white/40 hover:bg-white/10'}`}>
                      <Mic className={`w-8 h-8 transition-colors ${isRecording ? 'text-white' : 'text-white/50'}`} />
                    </button>
                </div>
                <div className="flex-1 relative flex items-center bg-white/5 backdrop-blur-3xl border border-white/10 rounded-[40px] p-2 transition-all focus-within:bg-white/10 focus-within:border-white/30 shadow-2xl">
                <input value={inputText} onChange={(e) => setInputText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && inputText.trim()) { onSendMessage(inputText); setInputText(""); }}} placeholder={isRecording ? (isZh ? "我正听着呢..." : "I'm listening...") : (isZh ? "想说点什么吗？" : "Say something...")} className="flex-1 bg-transparent border-none py-6 px-10 text-white placeholder:text-white/20 focus:outline-none text-xl font-light tracking-wide" />
                <button onClick={() => { if (inputText.trim()) { onSendMessage(inputText); setInputText(""); }}} disabled={!inputText.trim() || status === 'thinking'} className="p-5 bg-blue-600 text-white rounded-full hover:bg-blue-500 transition-all shadow-xl active:scale-95 disabled:bg-white/5 disabled:text-white/10">
                    <Send className="w-6 h-6" />
                </button>
                </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (isInteracting && selectedItem) {
    return (
      <div className="absolute inset-0 z-[600] flex flex-col justify-between p-8 bg-black/20 pointer-events-none">
        <div className="w-full flex justify-between items-start pointer-events-auto">
          <div className="bg-black/60 backdrop-blur-xl border border-white/5 rounded-3xl p-4 flex flex-col items-start min-w-[120px]">
             <span className="text-white/40 font-black text-[9px] tracking-widest mb-1">1</span>
             <span className="text-blue-400 font-black text-[10px] tracking-widest uppercase">VOICE INTERACT</span>
          </div>
          <button onClick={() => setIsInteracting(false)} className="bg-white/10 hover:bg-white/20 backdrop-blur-md p-4 rounded-full border border-white/10 text-white transition-all shadow-xl">
            <X className="w-6 h-6" />
          </button>
        </div>
        <div className="w-full flex justify-center mb-10 pointer-events-auto">
          <div className="bg-black/60 backdrop-blur-2xl px-10 py-3 rounded-full border border-white/5 flex items-center gap-8">
            {[
              { id: 'particle', label: isZh ? '通量' : 'FLUX' },
              { id: 'particles', label: isZh ? '粒子' : 'PARTICLES' },
              { id: 'turbulence', label: isZh ? '湍流' : 'TURBULENCE' },
              { id: 'kaleidoscope', label: isZh ? '波动' : 'WAVE' },
              { id: 'shining', label: isZh ? '闪耀' : 'SHINING' }
            ].map((m) => (
              <button key={m.id} onClick={() => setInteractiveMode(m.id as any)} className={`relative group transition-all duration-300 px-4 py-2 ${interactiveMode === m.id ? 'text-blue-400' : 'text-white/30 hover:text-white/60'}`}>
                <span className="text-[10px] font-black tracking-[0.3em] uppercase">{m.label}</span>
                {interactiveMode === m.id && <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-blue-400" />}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 z-[100] pointer-events-none flex flex-col justify-between p-8 overflow-hidden">
      {tutorialStep > 0 && !selectedItem && (
        <div className="absolute inset-0 z-[601] pointer-events-auto bg-black/40 backdrop-blur-[2px]">
            <div className={`absolute transition-all duration-500 p-8 rounded-[40px] bg-blue-600 shadow-2xl max-w-xs text-white border border-white/20
                ${tutorialStep === 1 ? 'top-[130px] left-8' : tutorialStep === 2 ? 'top-[130px] left-1/2 -translate-x-1/2' : tutorialStep === 3 ? 'top-[130px] right-8' : tutorialStep === 4 ? 'bottom-[140px] left-1/2 -translate-x-1/2' : 'bottom-[140px] right-8'}`}>
                <p className="text-sm font-medium mb-6 leading-relaxed">
                    {tutorialStep === 1 && (isZh ? "索引区显示当前花园中已在线的记忆碎片总数。" : "The Index shows the total number of memory fragments online in the garden.")}
                    {tutorialStep === 2 && (isZh ? "如果你记得某些关键词，可以在此快速检索对应的回忆。" : "Search here using keywords to quickly find specific moments.")}
                    {tutorialStep === 3 && (isZh ? "在此切换语言。我们会努力理解你的每一份情感。" : "Switch language here. We will strive to understand your every emotion.")}
                    {tutorialStep === 4 && (isZh ? "准备好了吗？点击此处，播下你自己的记忆种子。" : "Ready? Click here to plant your own memory seeds.")}
                    {tutorialStep === 5 && (isZh ? "背景音乐开关。引导完毕，祝旅途愉快。" : "Toggle background music. Guide complete.")}
                </p>
                <button onClick={nextTutorial} className="w-full bg-white text-blue-600 font-black py-3 rounded-full text-[10px] tracking-widest uppercase">
                    {tutorialStep === 5 ? (isZh ? "进入花园" : "FINISH") : (isZh ? "继续" : "NEXT")}
                </button>
            </div>
        </div>
      )}

      <div className="w-full grid grid-cols-3 items-start relative">
        <div className="flex justify-start">
          <div className={`bg-white/80 backdrop-blur-3xl p-8 rounded-[32px] w-[240px] shadow-2xl pointer-events-auto relative ${tutorialStep === 1 ? 'tutorial-highlight' : ''}`}>
             <h1 className="text-black font-black tracking-[0.2em] text-3xl uppercase mb-2">INDEX</h1>
             <p className="text-black/40 font-mono text-[10px] uppercase tracking-widest">{memoryCount} {isZh ? "碎片已在线" : "FRAGMENTS ONLINE"}</p>
          </div>
        </div>
        
        <div className="flex justify-center pt-2">
           <div className={`w-full max-w-md pointer-events-auto transition-all duration-500 rounded-full relative ${tutorialStep === 2 ? 'tutorial-highlight' : ''}`}>
              <input value={searchQuery} onChange={(e) => onSearchChange(e.target.value)} placeholder={isZh ? "搜索索引..." : "Search index..."} className="w-full bg-white/20 backdrop-blur-3xl border border-white/10 rounded-full py-4 px-10 text-white text-sm focus:outline-none focus:bg-white/30 transition-all placeholder:text-white/40 text-center font-medium" />
           </div>
        </div>

        <div className="flex justify-end">
          <button onClick={onToggleLanguage} className={`bg-white/80 backdrop-blur-3xl px-8 py-4 rounded-full shadow-2xl pointer-events-auto flex items-center gap-3 relative ${tutorialStep === 3 ? 'tutorial-highlight' : ''}`}><Globe className="w-4 h-4 text-black" /><span className="text-black font-black text-[10px] uppercase tracking-[0.2em]">{isZh ? "中文" : "ENGLISH"}</span></button>
        </div>
      </div>

      {selectedItem && !isChatOpen && !isInteracting && (
        <div className="absolute inset-0 flex items-center justify-center p-6 bg-black/40 backdrop-blur-[2px]">
           <div className="bg-[#050505] rounded-[48px] border border-white/10 w-full max-w-[420px] max-h-[85vh] overflow-hidden shadow-[0_40px_100px_rgba(0,0,0,0.9)] pointer-events-auto animate-in zoom-in-95 fade-in duration-500 flex flex-col">
              <div className="relative w-full aspect-[4/3] shrink-0">
                <img src={selectedItem.imageUrls[0] || UI_FALLBACK_IMAGE} className="w-full h-full object-cover" alt={selectedItem.title} />
                <button onClick={onClose} className="absolute top-6 right-6 p-2.5 bg-black/60 backdrop-blur-md rounded-full text-white/80 hover:bg-white hover:text-black transition-all"><X size={20} /></button>
              </div>
              <div className="p-10 space-y-8 bg-[#050505] overflow-y-auto custom-scrollbar flex-1">
                 <div>
                    <p className="text-blue-400 font-black text-[10px] tracking-[0.4em] mb-3 uppercase">{selectedItem.year}</p>
                    <h2 className="text-4xl font-black text-white tracking-widest uppercase mb-4 leading-tight">{selectedItem.title}</h2>
                    <p className="text-white/50 text-sm leading-relaxed font-medium">{selectedItem.details || selectedItem.description}</p>
                 </div>
                 <div className="grid grid-cols-2 gap-4">
                    <button onClick={() => setIsInteracting(true)} className="flex items-center justify-center gap-3 bg-[#3b82f6] hover:bg-[#2563eb] text-white font-black py-5 rounded-[24px] transition-all shadow-lg active:scale-95"><Play className="w-5 h-5 fill-current" /><span className="text-[10px] uppercase tracking-[0.2em]">{isZh ? "播放" : "PLAY"}</span></button>
                    <button onClick={onStartChat} className="flex items-center justify-center gap-3 bg-[#3b82f6] hover:bg-[#2563eb] text-white font-black py-5 rounded-[24px] transition-all shadow-lg active:scale-95"><MessageSquare className="w-5 h-5" /><span className="text-[10px] uppercase tracking-[0.2em]">{isZh ? "对话" : "AI CHAT"}</span></button>
                 </div>
              </div>
           </div>
        </div>
      )}

      <div className="w-full flex justify-center items-end relative pb-4">
        {!selectedItem && !isPlanting && (
          <button onClick={() => setIsPlanting(true)} className={`bg-black/90 backdrop-blur-3xl px-12 py-6 rounded-full border border-white/10 text-white pointer-events-auto flex items-center gap-5 hover:scale-105 transition-all shadow-2xl group ${tutorialStep === 4 ? 'tutorial-highlight scale-105' : ''}`}><Plus className="w-5 h-5" /><span className="text-xs font-black uppercase tracking-[0.3em]">{isZh ? "播种记忆碎片" : "ADD MEMORY FRAGMENT"}</span></button>
        )}
        <button onClick={toggleBgm} className={`absolute bottom-4 right-0 bg-blue-600 p-6 rounded-full shadow-2xl pointer-events-auto transition-all ${bgmPlaying ? 'animate-pulse' : 'bg-white/10 border border-white/10 text-white/40'} ${tutorialStep === 5 ? 'tutorial-highlight scale-105' : ''}`}><Music className={`w-6 h-6 ${bgmPlaying ? 'text-white' : ''}`} /></button>
      </div>

      {isPlanting && (
        <div className="absolute inset-0 z-[500] flex items-center justify-center bg-black/80 backdrop-blur-3xl pointer-events-auto">
          <div className="bg-[#0f0f15] border border-white/10 w-full max-w-2xl rounded-[50px] overflow-hidden shadow-2xl p-10 animate-in zoom-in-95 duration-500">
             <div className="flex justify-between items-center mb-10"><h2 className="text-white font-black text-4xl tracking-widest uppercase">{isZh ? "播种回忆" : "PLANT MEMORY"}</h2><button onClick={() => setIsPlanting(false)} className="p-4 bg-white/5 rounded-full hover:bg-white/10 transition-colors text-white/40"><X className="w-8 h-8" /></button></div>
             <form onSubmit={handlePlantSubmit} className="space-y-8">
                <input required value={newMemory.title} onChange={e => setNewMemory({...newMemory, title: e.target.value})} placeholder={isZh ? "给这段回忆起个名字" : "Name this memory"} className="w-full bg-white/5 border border-white/10 rounded-3xl py-5 px-8 text-white focus:outline-none focus:border-blue-500 text-lg" />
                <div className="grid grid-cols-2 gap-4">
                    <input type="date" value={newMemory.date} onChange={e => setNewMemory({...newMemory, date: e.target.value})} className="bg-white/5 border border-white/10 rounded-3xl py-5 px-8 text-white focus:outline-none focus:border-blue-500" />
                    <button type="button" onClick={() => fileInputRef.current?.click()} className="bg-white/5 border border-white/10 rounded-3xl flex items-center justify-center gap-2 text-white/40 hover:bg-white/10"><ImageIcon className="w-6 h-6" /><span className="text-xs uppercase font-black">{selectedFiles.length > 0 ? `${selectedFiles.length} files` : (isZh ? "选择照片" : "Images")}</span><input ref={fileInputRef} type="file" multiple accept="image/*" className="hidden" onChange={e => e.target.files && setSelectedFiles(Array.from(e.target.files))} /></button>
                </div>
                <textarea rows={4} value={newMemory.details} onChange={e => setNewMemory({...newMemory, details: e.target.value})} placeholder={isZh ? "写下那些难忘的细节..." : "Describe the unforgettable details..."} className="w-full bg-white/5 border border-white/10 rounded-[32px] py-6 px-8 text-white focus:outline-none focus:border-blue-500 resize-none" />
                <button type="submit" className="w-full bg-white hover:bg-blue-600 hover:text-white text-black font-black py-6 rounded-full transition-all tracking-[0.4em] uppercase text-xs">{isZh ? "确认播种" : "PLANT FRAGMENT"}</button>
             </form>
          </div>
        </div>
      )}
    </div>
  );
};
