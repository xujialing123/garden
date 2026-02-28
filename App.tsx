
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { World } from './components/World';
import { UI } from './components/UI';
import { MemoryItem, ChatMessage, GardenConfig, InteractiveMode } from './types';
import { INITIAL_MEMORY, generateRandomPosition, generateRandomRotation } from './constants';
import { createLinChat, sendChatMessageStream, generateGeminiSpeech } from './services/gemini';
import { getOrInitGardenConfig, updateGardenConfig, getMediaUrl, saveMedia } from './services/storage';
import { Chat } from "@google/genai";
import { HandTracker } from './components/HandTracker';

const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?q=80&w=1600&auto=format&fit=crop';

const decodePCM = (data: Uint8Array, ctx: AudioContext, sampleRate: number = 24000, numChannels: number = 1): AudioBuffer => {
  const dataInt16 = new Int16Array(data.buffer, data.byteOffset, Math.floor(data.byteLength / 2));
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);
  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
};

function App() {
  const [gardenConfig, setGardenConfig] = useState<GardenConfig | null>(null);
  const [showIntro, setShowIntro] = useState(true); 
  const [showSplash, setShowSplash] = useState(false); 
  const [isLoading, setIsLoading] = useState(true); 
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [selectedItem, setSelectedItem] = useState<MemoryItem | null>(null);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [pinchData, setPinchData] = useState({ x: 0, y: 0, z: 0, isPinching: false });
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [handTrackerStatus, setHandTrackerStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  
  const [isInteracting, setIsInteracting] = useState(false);
  const [interactiveMode, setInteractiveMode] = useState<InteractiveMode>('particle');
  const [audioLevel, setAudioLevel] = useState(0);
  
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [status, setStatus] = useState<'idle' | 'thinking' | 'speaking'>('idle');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [bgmPlaying, setBgmPlaying] = useState(false);
  
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const chatSessionRef = useRef<Chat | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const audioLevelRef = useRef<number>(0);
  
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);

  const visualizerImage = useMemo(() => {
    if (selectedItem && selectedItem.imageUrls.length > 0) {
      return selectedItem.imageUrls[0] || FALLBACK_IMAGE;
    }
    return null;
  }, [selectedItem]);

  useEffect(() => {
    let active = true;
    let checkTimer: number;

    const setupCamera = async () => {
      if (!showIntro) {
        if (cameraStreamRef.current) {
          cameraStreamRef.current.getTracks().forEach(t => t.stop());
          cameraStreamRef.current = null;
        }
        return;
      }

      try {
        setCameraError(null);
        const stream = await navigator.mediaDevices.getUserMedia({ 
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" }, 
          audio: false 
        });
        
        if (!active) {
          stream.getTracks().forEach(t => t.stop());
          return;
        }

        cameraStreamRef.current = stream;
        if (videoRef.current) {
          const video = videoRef.current;
          video.srcObject = stream;
          video.setAttribute('playsinline', 'true');
          video.muted = true;
          
          const waitForVideoReady = async () => {
             if (!active || !video) return;
             try {
               await video.play();
               if (video.videoWidth > 0) {
                 console.log("Camera started successfully.");
               } else {
                 checkTimer = window.setTimeout(waitForVideoReady, 50);
               }
             } catch (e) {
               checkTimer = window.setTimeout(waitForVideoReady, 200);
             }
          };
          waitForVideoReady();
        }
      } catch (err: any) {
        console.warn("Camera access failed:", err);
        setCameraError(err.name === 'NotAllowedError' ? 'Permission Denied' : 'Hardware Error');
        setHandTrackerStatus('error');
      }
    };

    setupCamera();
    return () => { 
      active = false;
      clearTimeout(checkTimer);
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach(t => t.stop());
        cameraStreamRef.current = null;
      }
    };
  }, [showIntro]);

  useEffect(() => {
    if (!isInteracting && !isChatOpen) {
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach(t => t.stop());
        micStreamRef.current = null;
      }
      setAudioLevel(0);
      return;
    }

    const startMic = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micStreamRef.current = stream;
        const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
        audioContextRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        micAnalyserRef.current = analyser;

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const update = () => {
          if (!micAnalyserRef.current) return;
          micAnalyserRef.current.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
          const level = sum / dataArray.length / 255;
          setAudioLevel(level);
          audioLevelRef.current = level;
          requestAnimationFrame(update);
        };
        update();
      } catch (e) {
        console.error("Mic failed:", e);
      }
    };
    startMic();
  }, [isInteracting, isChatOpen]);

  useEffect(() => {
    const init = async () => {
      const config = getOrInitGardenConfig();
      setGardenConfig(config);
      const storedMeta = localStorage.getItem(`garden_memories_${config.gardenId}`);
      if (storedMeta) {
        try {
          const parsedMeta: MemoryItem[] = JSON.parse(storedMeta);
          const loadedMemories = await Promise.all(parsedMeta.map(async (m) => {
             const resolvedImages = await Promise.all((m.imageUrls || []).map(async key => {
                if (key.includes('picsum.photos')) return FALLBACK_IMAGE;
                return (await getMediaUrl(key)) || FALLBACK_IMAGE;
             }));
             const resolvedAudio = m.audioUrl ? (await getMediaUrl(m.audioUrl)) || undefined : undefined;
             return { 
               ...m, 
               imageUrls: resolvedImages as string[], 
               audioUrl: resolvedAudio,
               position: m.position || [0, 0, 0],
               rotation: m.rotation || [0, 0, 0]
             };
          }));
          setMemories(loadedMemories.length > 0 ? loadedMemories : [INITIAL_MEMORY]);
        } catch (e) { setMemories([INITIAL_MEMORY]); }
      } else { setMemories([INITIAL_MEMORY]); }
      setIsLoading(false);
    };
    init();
  }, []);

  useEffect(() => {
    bgmRef.current = new Audio('https://cdn.pixabay.com/download/audio/2022/05/27/audio_1808fbf07a.mp3?filename=ambient-piano-amp-strings-10711.mp3'); 
    bgmRef.current.loop = true;
    bgmRef.current.volume = 0.2;
  }, []);

  const toggleBgm = () => {
    if (!bgmRef.current) return;
    if (bgmPlaying) bgmRef.current.pause();
    else bgmRef.current.play().catch(() => {});
    setBgmPlaying(!bgmPlaying);
  };

  const handleToggleLanguage = () => {
    if (!gardenConfig) return;
    const newLang: 'zh' | 'en' = gardenConfig.language === 'en' ? 'zh' : 'en';
    const updatedConfig: GardenConfig = { ...gardenConfig, language: newLang };
    setGardenConfig(updatedConfig);
    updateGardenConfig(updatedConfig);
  };

  const handleSwipeSuccess = () => {
      if (isTransitioning) return;
      setIsTransitioning(true);
      setTimeout(() => { 
        setIsTransitioning(false); 
        setShowIntro(false); 
        setShowSplash(true); 
        if (!bgmPlaying) toggleBgm(); 
      }, 2500); 
  };

  const initAudioContext = () => {
    if (!audioContextRef.current) audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    if (audioContextRef.current.state === 'suspended') audioContextRef.current.resume();
    return audioContextRef.current;
  };

  const handleCompleteIntro = () => {
    if (!gardenConfig) return;
    const updatedConfig: GardenConfig = { ...gardenConfig, introCompleted: true };
    setGardenConfig(updatedConfig);
    updateGardenConfig(updatedConfig);
  };

  const handlePlantMemory = async (title: string, year: string, details: string, images: File[], audio: Blob | null) => {
    if (!gardenConfig) return;
    setIsLoading(true);
    try {
      const imgKeys = await Promise.all(images.map(async (img) => {
        const key = `img_${crypto.randomUUID()}`;
        await saveMedia(key, img);
        return key;
      }));
      let audioKey: string | undefined;
      if (audio) {
        audioKey = `audio_${crypto.randomUUID()}`;
        await saveMedia(audioKey, audio);
      }
      const newItem: MemoryItem = {
        id: crypto.randomUUID(), title, year, details, description: details.slice(0, 100), type: 'image',
        imageUrls: imgKeys, audioUrl: audioKey, position: generateRandomPosition(), rotation: generateRandomRotation(), timestamp: Date.now()
      };
      const updatedMemoriesForStorage = [...memories, newItem];
      localStorage.setItem(`garden_memories_${gardenConfig.gardenId}`, JSON.stringify(updatedMemoriesForStorage));
      const resolvedImages = await Promise.all(newItem.imageUrls.map(async key => (await getMediaUrl(key)) || FALLBACK_IMAGE));
      const activeNewItem = { ...newItem, imageUrls: resolvedImages };
      setMemories(prev => [...prev, activeNewItem]);
    } catch (e) { console.error(e); } finally { setIsLoading(false); }
  };

  const stopAudio = () => {
    if (sourceNodeRef.current) {
        try { sourceNodeRef.current.stop(); } catch(e) {}
        sourceNodeRef.current = null;
    }
  };

  const handleStartChat = async () => {
    if (!selectedItem || !gardenConfig) return;
    setIsChatOpen(true);
    chatSessionRef.current = createLinChat(selectedItem, gardenConfig.language);
    setStatus('thinking');
    
    const analysisPrompt = gardenConfig.language === 'zh' 
        ? "看到这个记忆片段，你想对我说什么？请直接开启话题。" 
        : "Seeing this memory fragment, what would you like to say to me? Please start the conversation.";
    
    let fullAiText = '';
    try {
        const stream = sendChatMessageStream(chatSessionRef.current, analysisPrompt);
        for await (const chunk of stream) {
            fullAiText += chunk;
            setMessages(prev => {
                const last = prev[prev.length - 1];
                if (last && last.role === 'ai') {
                    return [...prev.slice(0, -1), { ...last, text: fullAiText }];
                } else {
                    return [...prev, { id: crypto.randomUUID(), role: 'ai', text: fullAiText }];
                }
            });
        }

        if (fullAiText.trim()) {
            setStatus('speaking');
            const audioData = await generateGeminiSpeech(fullAiText);
            if (audioData) {
                const ctx = initAudioContext();
                const buffer = decodePCM(new Uint8Array(atob(audioData).split("").map(c => c.charCodeAt(0))), ctx);
                stopAudio();
                const source = ctx.createBufferSource();
                source.buffer = buffer;
                source.connect(ctx.destination);
                source.onended = () => setStatus('idle');
                source.start();
                sourceNodeRef.current = source;
            } else {
                setStatus('idle');
            }
        } else {
            setStatus('idle');
        }
    } catch (e) {
        console.error("Chat Initiation Error:", e);
        setStatus('idle');
    }
  };

  const handleSendMessage = async (text: string) => {
    if (!text.trim() || !chatSessionRef.current || !gardenConfig) return;
    
    setMessages(prev => [...prev, { id: crypto.randomUUID(), role: 'user', text }]);
    setStatus('thinking');
    stopAudio();

    let fullAiText = '';
    try {
        const stream = sendChatMessageStream(chatSessionRef.current, text);
        for await (const chunk of stream) {
            fullAiText += chunk;
            setMessages(prev => {
                const last = prev[prev.length - 1];
                if (last && last.role === 'ai') {
                    return [...prev.slice(0, -1), { ...last, text: fullAiText }];
                } else {
                    return [...prev, { id: crypto.randomUUID(), role: 'ai', text: fullAiText }];
                }
            });
        }

        if (fullAiText.trim()) {
            setStatus('speaking');
            const audioData = await generateGeminiSpeech(fullAiText);
            if (audioData) {
                const ctx = initAudioContext();
                const buffer = decodePCM(new Uint8Array(atob(audioData).split("").map(c => c.charCodeAt(0))), ctx);
                const source = ctx.createBufferSource();
                source.buffer = buffer;
                source.connect(ctx.destination);
                source.onended = () => setStatus('idle');
                source.start();
                sourceNodeRef.current = source;
            } else {
                setStatus('idle');
            }
        } else {
            setStatus('idle');
        }
    } catch (e) {
        console.error("Chat Message Error:", e);
        setStatus('idle');
    }
  };

  const filteredMemories = useMemo(() => {
    if (!searchQuery) return memories;
    return memories.filter(m => m.title.toLowerCase().includes(searchQuery.toLowerCase()) || m.details.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [memories, searchQuery]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-black">
      <World 
        showIntro={showIntro} 
        showSplash={showSplash}
        isTransitioning={isTransitioning}
        isLoading={isLoading}
        onSelect={setSelectedItem}
        selectedItem={selectedItem}
        audioRef={audioLevelRef}
        visualizerImage={visualizerImage}
        memories={filteredMemories}
        gardenConfig={gardenConfig}
        pinchData={pinchData}
        onSwipeSuccess={handleSwipeSuccess}
        isInteracting={isInteracting}
        interactiveMode={interactiveMode}
        audioLevel={audioLevel}
        isChatOpen={isChatOpen}
      />

      {showIntro && (
        <>
            <video ref={videoRef} className="hidden" />
            <HandTracker onPinch={setPinchData} videoRef={videoRef} onStatusChange={setHandTrackerStatus} />
        </>
      )}

      <UI 
        selectedItem={selectedItem} 
        onClose={() => { 
            setSelectedItem(null); 
            setIsChatOpen(false); 
            setIsInteracting(false); 
            setMessages([]); 
            stopAudio();
        }}
        messages={messages}
        onSendMessage={handleSendMessage}
        status={status}
        bgmPlaying={bgmPlaying}
        toggleBgm={toggleBgm}
        isChatOpen={isChatOpen}
        onStartChat={handleStartChat}
        showIntro={showIntro}
        showSplash={showSplash}
        onEnterGarden={() => setShowSplash(false)}
        isLoading={isLoading}
        isTransitioning={isTransitioning}
        gardenConfig={gardenConfig}
        onToggleLanguage={handleToggleLanguage}
        videoRef={videoRef}
        memoryCount={memories.length}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onPlantMemory={handlePlantMemory}
        isInteracting={isInteracting}
        setIsInteracting={setIsInteracting}
        interactiveMode={interactiveMode}
        setInteractiveMode={setInteractiveMode}
        audioLevel={audioLevel}
        handTrackerStatus={handTrackerStatus}
        onManualSwipe={handleSwipeSuccess}
        onCompleteIntro={handleCompleteIntro}
      />

      {cameraError && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[1000] bg-red-600/80 backdrop-blur-md px-4 py-2 rounded-full text-white text-[10px] font-black tracking-widest uppercase">
            {cameraError}
          </div>
      )}
    </div>
  );
}

export default App;
