import { useState, useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Mic, MicOff, Globe, Activity, Search, Volume2, ChevronDown, ChevronUp } from 'lucide-react';
import { setInputLanguage, addMessage, clearMessages } from '../store/slices/translationSlice';
import io from 'socket.io-client';
import { languages } from './languages';
import { userSession } from '../utils/userSession';

const InputText = () => {
  const dispatch = useDispatch();
  const { inputLanguage, outputLanguage } = useSelector((state) => state.translation);
  
  const [isRecording, setIsRecording] = useState(false);
  const [transcription, setTranscription] = useState('');
  const [messages, setMessages] = useState([]);
  const [isSupported, setIsSupported] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [socket, setSocket] = useState(null);
  const [isLanguageExpanded, setIsLanguageExpanded] = useState(false);
  const [userId, setUserId] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isHolding, setIsHolding] = useState(false);
  const [permissionStatus, setPermissionStatus] = useState('unknown');

  const recognitionRef = useRef(null);
  const messagesEndRef = useRef(null);
  const outputLanguageRef = useRef(outputLanguage);
  const userIdRef = useRef(null);
  const holdTimeoutRef = useRef(null);
  const touchIdentifierRef = useRef(null);
  const micButtonRef = useRef(null);
  const isHoldingRef = useRef(false);
  const restartTimeoutRef = useRef(null);
  const fullTranscriptRef = useRef('');
  const lastProcessedIndexRef = useRef(0);
  const hasProcessedRef = useRef(false);
  const isStoppingRef = useRef(false); // New ref to prevent multiple stops

  useEffect(() => {
    outputLanguageRef.current = outputLanguage;
  }, [outputLanguage]);

  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  useEffect(() => {
    isHoldingRef.current = isHolding;
  }, [isHolding]);

  useEffect(() => {
    checkMicrophonePermissionStatus();
  }, []);

  const checkMicrophonePermissionStatus = async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const hasMicrophone = devices.some(device => device.kind === 'audioinput');
      
      if (!hasMicrophone) {
        setPermissionStatus('denied');
        return;
      }

      if (navigator.permissions && navigator.permissions.query) {
        const permission = await navigator.permissions.query({ name: 'microphone' });
        setPermissionStatus(permission.state);
        
        permission.onchange = () => {
          setPermissionStatus(permission.state);
        };
      } else {
        setPermissionStatus('unknown');
      }
    } catch (error) {
      console.log('Could not check microphone permission status:', error);
      setPermissionStatus('unknown');
    }
  };

  useEffect(() => {
    const handleUserSessionUpdate = (newUserId) => {
      setUserId(newUserId);
    };

    userSession.addListener(handleUserSessionUpdate);
    
    if (userSession.getUserId()) {
      setUserId(userSession.getUserId());
    }

    return () => {
      userSession.removeListener(handleUserSessionUpdate);
    };
  }, []);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (isLanguageExpanded && !event.target.closest('.language-selector-container')) {
        setIsLanguageExpanded(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isLanguageExpanded]);

  useEffect(() => {
    const existingUserId = userSession.getUserId();
    
    const newSocket = io('https://test.anylab.co.in', {
      auth: {
        userId: existingUserId
      }
    });
    
    setSocket(newSocket);
    userSession.setSocket(newSocket);

    newSocket.on('connect', () => {
      console.log('✅ InputText: Connected to server');
      setIsConnected(true);
    });

    newSocket.on('userConnected', (data) => {
      console.log('🎯 InputText: User ID assigned:', data.userId);
      setUserId(data.userId);
      userSession.setUserId(data.userId);
      
      newSocket.emit('startTranslationSession', {
        inputLanguage: inputLanguage,
        outputLanguage: outputLanguageRef.current,
      });
    });

    newSocket.on('disconnect', () => {
      console.log('❌ InputText: Disconnected from server');
      setIsConnected(false);
    });

    return () => {
      if (newSocket) {
        newSocket.emit('endTranslationSession');
        newSocket.disconnect();
      }
    };
  }, []);

  const requestMicrophonePermission = async () => {
    try {
      console.log('🎤 Requesting microphone permission...');
      
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      
      stream.getTracks().forEach(track => {
        track.stop();
      });
      
      console.log('✅ Microphone permission granted');
      setPermissionStatus('granted');
      return true;
      
    } catch (error) {
      console.error('❌ Microphone permission denied:', error);
      setPermissionStatus('denied');
      
      let errorMessage = 'Microphone access is required for voice input.';
      
      if (error.name === 'NotAllowedError') {
        errorMessage = 'Microphone permission was denied. Please allow microphone access in your browser settings and try again.';
      } else if (error.name === 'NotFoundError') {
        errorMessage = 'No microphone found on your device.';
      } else if (error.name === 'NotSupportedError') {
        errorMessage = 'Microphone access is not supported in your browser.';
      }
      
      alert(errorMessage);
      return false;
    }
  };

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    
    if (!SpeechRecognition) {
      console.error('Web Speech API is not supported in this browser');
      setIsSupported(false);
      return;
    }

    setIsSupported(true);

    recognitionRef.current = new SpeechRecognition();
    recognitionRef.current.continuous = true;
    recognitionRef.current.interimResults = true;
    recognitionRef.current.lang = inputLanguage;
    recognitionRef.current.maxAlternatives = 1;

    recognitionRef.current.onstart = () => {
      console.log('✅ Speech recognition started');
      setIsRecording(true);
      lastProcessedIndexRef.current = 0;
      hasProcessedRef.current = false;
    };

    recognitionRef.current.onresult = (event) => {
      console.log('📝 Results received, resultIndex:', event.resultIndex, 'total results:', event.results.length);
      
      let interimTranscript = '';
      let finalTranscript = fullTranscriptRef.current;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript.trim();
        
        if (event.results[i].isFinal) {
          finalTranscript = transcript;
          lastProcessedIndexRef.current = i + 1;
        } else {
          interimTranscript = transcript;
        }
      }

      if (finalTranscript !== fullTranscriptRef.current) {
        fullTranscriptRef.current = finalTranscript;
      }

      let displayText = finalTranscript;
      if (interimTranscript && !finalTranscript.includes(interimTranscript)) {
        displayText = finalTranscript ? finalTranscript + ' ' + interimTranscript : interimTranscript;
      }

      setTranscription(displayText);
      
      console.log('Final:', finalTranscript, '| Interim:', interimTranscript, '| Display:', displayText);
    };

    recognitionRef.current.onerror = (event) => {
      console.error('Speech recognition error:', event.error);
      
      if (event.error === 'not-allowed') {
        setPermissionStatus('denied');
        stopRecording();
        alert('Microphone access denied. Please allow microphone access and try again.');
      } else if (event.error === 'network') {
        console.error('Network error, will retry...');
      } else if (event.error === 'aborted') {
        console.log('Recognition aborted, will restart if still holding');
      } else if (event.error === 'no-speech') {
        console.log('No speech detected, continuing...');
      }
    };

    recognitionRef.current.onend = () => {
      console.log('Speech recognition ended, holding:', isHoldingRef.current, 'stopping:', isStoppingRef.current);
      setIsRecording(false);
      
      // Only auto-restart if still holding AND not in the process of stopping
      if (isHoldingRef.current && !isStoppingRef.current) {
        clearTimeout(restartTimeoutRef.current);
        restartTimeoutRef.current = setTimeout(() => {
          if (isHoldingRef.current && !isStoppingRef.current && recognitionRef.current) {
            try {
              console.log('🔄 Auto-restarting recognition...');
              recognitionRef.current.start();
            } catch (error) {
              if (error.name !== 'InvalidStateError') {
                console.error('Error restarting recognition:', error);
              }
            }
          }
        }, 100);
      }
    };

    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (error) {
          console.log('Error stopping recognition on cleanup:', error);
        }
      }
      clearTimeout(restartTimeoutRef.current);
    };
  }, [inputLanguage]);

  const processFinalText = () => {
    if (hasProcessedRef.current) {
      console.log('⚠️ Text already processed, skipping...');
      return;
    }

    const finalText = fullTranscriptRef.current.trim();
    
    console.log('🎯 Final text to process:', finalText);
    
    if (finalText) {
      console.log('📤 Sending to server for translation...');
      
      const newMessage = {
        id: Date.now(),
        text: finalText,
        language: inputLanguage,
        timestamp: new Date().toLocaleTimeString(),
      };
      
      setMessages((prev) => [...prev, newMessage]);
      dispatch(addMessage(newMessage));

      const currentOutputLanguage = outputLanguageRef.current;
      
      if (socket && socket.connected) {
        socket.emit('translateMessage', {
          text: finalText,
          inputLanguage: inputLanguage,
          outputLanguage: currentOutputLanguage,
        });
        console.log('✅ Message sent to backend for translation');
      } else {
        console.log('❌ Socket not connected, cannot send message');
      }

      hasProcessedRef.current = true;
    } else {
      console.log('❌ No text to process');
    }
  };

  const startRecording = async () => {
    if (!isSupported) {
      alert('Speech recognition is not supported in your browser.');
      return;
    }

    if (permissionStatus !== 'granted') {
      const hasPermission = await requestMicrophonePermission();
      if (!hasPermission) {
        return;
      }
    }

    console.log('🎤 Starting recording...');
    
    try {
      // Reset stopping flag
      isStoppingRef.current = false;
      
      // Reset transcript tracking ONLY for new recording
      fullTranscriptRef.current = '';
      lastProcessedIndexRef.current = 0;
      setTranscription('');
      hasProcessedRef.current = false; // Allow new processing
      
      recognitionRef.current.lang = inputLanguage;
      recognitionRef.current.start();
      setIsHolding(true);
      isHoldingRef.current = true;
    } catch (error) {
      if (error.name === 'InvalidStateError') {
        console.log('Recognition already started');
        setIsHolding(true);
        isHoldingRef.current = true;
      } else {
        console.error('Error starting recognition:', error);
        
        if (error.message.includes('permission') || error.name === 'NotAllowedError') {
          setPermissionStatus('denied');
          const hasPermission = await requestMicrophonePermission();
          if (hasPermission) {
            setTimeout(() => startRecording(), 500);
          }
        } else {
          alert('Error starting speech recognition: ' + error.message);
        }
      }
    }
  };

  const stopRecording = () => {
    console.log('🛑 Stopping recording...');
    console.log('Current transcript:', fullTranscriptRef.current);
    
    // Prevent multiple stops
    if (isStoppingRef.current) {
      console.log('⚠️ Already stopping, ignoring duplicate stop call');
      return;
    }
    
    // Set stopping flag immediately
    isStoppingRef.current = true;
    
    // Stop holding state first
    setIsHolding(false);
    isHoldingRef.current = false;
    
    // Clear any restart timeouts
    clearTimeout(restartTimeoutRef.current);
    clearTimeout(holdTimeoutRef.current);
    
    // Stop the recognition immediately
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
        console.log('✅ Recognition stopped');
      } catch (error) {
        console.log('Error stopping recognition:', error);
      }
    }
    
    // Update recording state
    setIsRecording(false);
    
    // Process the text after a small delay to ensure recognition has fully stopped
    setTimeout(() => {
      processFinalText();
      
      // Clear only the live transcription display, keep the transcript data
      setTimeout(() => {
        setTranscription(''); // Clear the yellow "Listening..." box
        // DON'T clear fullTranscriptRef.current - keep it for reference
        // DON'T reset hasProcessedRef - it's already processed
        isStoppingRef.current = false; // Reset stopping flag for next recording
        console.log('✅ Cleanup complete, ready for next recording');
      }, 500);
    }, 100);
  };

  const handleMouseDown = (e) => {
    e.preventDefault();
    console.log('🖱️ Mouse down - starting recording');
    clearTimeout(holdTimeoutRef.current);
    holdTimeoutRef.current = setTimeout(() => {
      startRecording();
    }, 50);
  };

  const handleMouseUp = () => {
    console.log('🖱️ Mouse up - stopping recording');
    clearTimeout(holdTimeoutRef.current);
    if (isHoldingRef.current) {
      stopRecording();
    }
  };

  const handleMouseLeave = () => {
    console.log('🖱️ Mouse leave - stopping recording if holding');
    if (isHoldingRef.current) {
      stopRecording();
    }
  };

  const handleTouchStart = (e) => {
    e.preventDefault();
    console.log('📱 Touch start - starting recording');
    const touch = e.touches[0];
    touchIdentifierRef.current = touch.identifier;
    
    clearTimeout(holdTimeoutRef.current);
    holdTimeoutRef.current = setTimeout(() => {
      startRecording();
    }, 50);
  };

  const handleTouchEnd = (e) => {
    e.preventDefault();
    console.log('📱 Touch end - stopping recording');
    clearTimeout(holdTimeoutRef.current);
    if (isHoldingRef.current) {
      stopRecording();
    }
  };

  const handleTouchMove = (e) => {
    if (isHoldingRef.current) {
      const touch = Array.from(e.touches).find(t => t.identifier === touchIdentifierRef.current);
      if (!touch) {
        console.log('📱 Touch moved away - stopping recording');
        stopRecording();
      }
    }
  };

  const handleClearMessages = () => {
    setMessages([]);
    dispatch(clearMessages());
  };

  const handleLanguageChange = (e) => {
    dispatch(setInputLanguage(e.target.value));
    setIsLanguageExpanded(false);
  };

  const toggleLanguageExpanded = () => {
    setIsLanguageExpanded(!isLanguageExpanded);
  };

  const filteredLanguages = languages.filter(lang =>
    lang.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    lang.code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getCurrentLanguageName = () => {
    const currentLang = languages.find(lang => lang.code === inputLanguage);
    return currentLang ? currentLang.name : inputLanguage;
  };

  if (!isSupported) {
    return (
      <div className="max-w-4xl mx-auto p-6">
        <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
          <h2 className="text-xl font-bold text-red-900 mb-2">Browser Not Supported</h2>
          <p className="text-red-700 mb-4">
            Speech recognition is not supported in your browser.
          </p>
          <p className="text-sm text-red-600">
            Please use: Chrome, Edge, or Safari
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-blue-50 border border-blue-200 rounded px-3 py-2 text-xs">
        <strong>Debug:</strong> 
        Permission: {permissionStatus} | 
        Holding: {isHolding ? '✅' : '❌'} | 
        Recording: {isRecording ? '✅' : '❌'} |
        Connected: {isConnected ? '✅' : '❌'} |
        User: {userId || 'None'} |
        Text: {transcription.length} chars |
        Processed: {hasProcessedRef.current ? '✅' : '❌'}
      </div>

      {permissionStatus === 'denied' && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3">
          <div className="text-center">
            <p className="text-sm text-red-700 mb-2">
              Microphone access is blocked. Please allow microphone permission in your browser settings.
            </p>
            <button
              onClick={requestMicrophonePermission}
              className="bg-red-500 hover:bg-red-600 text-white px-3 py-1 rounded text-xs font-medium"
            >
              Retry Permission
            </button>
          </div>
        </div>
      )}

      <div className="language-selector-container">
        <button
          onClick={toggleLanguageExpanded}
          disabled={isHolding}
          className={`w-full flex items-center justify-between p-4 border border-gray-300 rounded-lg transition-all ${
            isHolding ? 'bg-gray-100 opacity-50 cursor-not-allowed' : 'bg-gray-50 hover:bg-gray-100 cursor-pointer'
          } ${isLanguageExpanded ? 'rounded-b-none border-b-0' : ''}`}
        >
          <div className="flex items-center space-x-3">
            <Globe className="w-5 h-5 text-gray-600" />
            <div className="text-left">
              <div className="text-sm font-semibold text-gray-700">Input Language</div>
              <div className="text-xs text-gray-500">{getCurrentLanguageName()}</div>
            </div>
          </div>
          {isLanguageExpanded ? (
            <ChevronUp className="w-4 h-4 text-gray-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-gray-500" />
          )}
        </button>

        {isLanguageExpanded && (
          <div className="bg-gray-50 border border-gray-300 border-t-0 rounded-b-lg p-4">
            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search language..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                disabled={isHolding}
                className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed text-sm"
              />
            </div>

            <select
              value={inputLanguage}
              onChange={handleLanguageChange}
              disabled={isHolding}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed text-sm"
              size={5}
            >
              {filteredLanguages.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="bg-gray-50 border border-gray-300 rounded-lg p-4 min-h-[300px] max-h-[300px] overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-700">Detected Messages:</h3>
          {messages.length > 0 && (
            <button
              onClick={handleClearMessages}
              className="text-xs text-red-500 hover:text-red-700 underline"
            >
              Clear All
            </button>
          )}
        </div>
        
        <div className="space-y-2">
          {messages.length === 0 && !isHolding && (
            <p className="text-gray-400 italic text-center py-8 text-sm">
              {permissionStatus === 'granted' 
                ? 'Press and hold the mic button to speak...' 
                : 'Hold the mic button to start speaking...'}
            </p>
          )}
          
          {messages.map((message) => (
            <div
              key={message.id}
              className="bg-blue-50 border border-blue-200 rounded-lg p-3"
            >
              <div className="flex items-start justify-between mb-1">
                <div className="flex items-center space-x-2">
                  <Volume2 className="w-3 h-3 text-blue-600" />
                  <span className="text-xs text-blue-600 font-medium">
                    {languages.find(l => l.code === message.language)?.name || message.language}
                  </span>
                </div>
                <span className="text-xs text-gray-500">{message.timestamp}</span>
              </div>
              <p className="text-gray-800 text-sm">{message.text}</p>
            </div>
          ))}
          
          {isHolding && transcription && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
              <div className="flex items-center space-x-2 mb-1">
                <div className="w-2 h-2 bg-yellow-500 rounded-full animate-pulse"></div>
                <span className="text-xs text-yellow-700 font-medium">Listening...</span>
              </div>
              <p className="text-gray-700 text-sm font-medium">{transcription}</p>
            </div>
          )}

          {isHolding && !transcription && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3">
              <div className="flex items-center space-x-2">
                <Activity className="w-4 h-4 text-green-600 animate-pulse" />
                <span className="text-xs text-green-700 font-medium">
                  Listening... Speak now
                </span>
              </div>
            </div>
          )}
          
          <div ref={messagesEndRef} />
        </div>
      </div>

      <div className="flex flex-col items-center space-y-3">
        <button
          ref={micButtonRef}
          onMouseDown={handleMouseDown}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseLeave}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onTouchMove={handleTouchMove}
          className={`relative flex items-center justify-center w-16 h-16 rounded-full transition-all ${
            isHolding
              ? 'bg-red-500 hover:bg-red-600 shadow-lg shadow-red-500/50 scale-110'
              : 'bg-blue-600 hover:bg-blue-700 shadow-lg'
          } active:scale-95 touch-none select-none`}
          style={{ 
            userSelect: 'none', 
            WebkitUserSelect: 'none', 
            WebkitTouchCallout: 'none',
            touchAction: 'manipulation'
          }}
        >
          {isHolding ? (
            <>
              <MicOff className="w-6 h-6 text-white" />
              <span className="absolute -top-1 -right-1 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
              </span>
            </>
          ) : (
            <Mic className="w-6 h-6 text-white" />
          )}
        </button>
        
        <p className="text-xs text-gray-600 font-medium text-center">
          {isHolding 
            ? 'Speaking... Release to stop' 
            : 'Press and hold to speak'}
        </p>
        
        {isHolding && (
          <p className="text-xs text-red-500 font-medium animate-pulse">
            🎤 Recording... Release to send
          </p>
        )}
      </div>
    </div>
  );
};

export default InputText;