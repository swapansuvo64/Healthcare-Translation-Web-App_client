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

  const recognitionRef = useRef(null);
  const messagesEndRef = useRef(null);
  const outputLanguageRef = useRef(outputLanguage);
  const userIdRef = useRef(null);

  // Update ref whenever outputLanguage changes
  useEffect(() => {
    outputLanguageRef.current = outputLanguage;
    console.log('🔄 OutputLanguage updated in InputText:', outputLanguage);
  }, [outputLanguage]);

  // Update ref whenever userId changes
  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  // Listen for user session changes
  useEffect(() => {
    const handleUserSessionUpdate = (newUserId) => {
      console.log('🔄 InputText: User session updated:', newUserId);
      setUserId(newUserId);
    };

    userSession.addListener(handleUserSessionUpdate);
    
    // Set initial user ID if already available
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

  // Close language dropdown when clicking outside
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

  // Initialize WebSocket connection
  useEffect(() => {
    console.log('🔌 InputText: Initializing WebSocket connection...');
    
    const existingUserId = userSession.getUserId();
    console.log('📋 Existing user ID:', existingUserId);
    
    const newSocket = io('http://localhost:8000', {
      auth: {
        userId: existingUserId
      }
    });
    
    setSocket(newSocket);
    userSession.setSocket(newSocket);

    newSocket.on('connect', () => {
      console.log('✅ InputText: Connected to translation server');
      setIsConnected(true);
    });

    newSocket.on('userConnected', (data) => {
      console.log('🎯 InputText: User ID assigned:', data.userId);
      setUserId(data.userId);
      userSession.setUserId(data.userId);
      
      // Start session after we have the user ID
      console.log('📤 InputText: Starting session with:', { 
        inputLanguage, 
        outputLanguage: outputLanguageRef.current 
      });
      newSocket.emit('startTranslationSession', {
        inputLanguage: inputLanguage,
        outputLanguage: outputLanguageRef.current,
      });
    });

    newSocket.on('disconnect', () => {
      console.log('❌ InputText: Disconnected from translation server');
      setIsConnected(false);
    });

    return () => {
      if (newSocket) {
        console.log('🔌 InputText: Closing WebSocket connection');
        newSocket.emit('endTranslationSession');
        newSocket.disconnect();
      }
    };
  }, []);
  // Initialize Speech Recognition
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

    recognitionRef.current.onstart = () => {
      console.log('✅ Speech recognition started');
    };

    recognitionRef.current.onresult = (event) => {
      let interimTranscript = '';
      let finalTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        
        if (event.results[i].isFinal) {
          finalTranscript += transcript + ' ';
          console.log('Final transcript:', transcript);
        } else {
          interimTranscript += transcript;
        }
      }

      if (interimTranscript) {
        setTranscription(interimTranscript);
      }

      if (finalTranscript.trim()) {
        const newMessage = {
          id: Date.now(),
          text: finalTranscript.trim(),
          language: inputLanguage,
          timestamp: new Date().toLocaleTimeString(),
        };
        
        setMessages((prev) => [...prev, newMessage]);
        dispatch(addMessage(newMessage));
        setTranscription('');

        // Use the ref to get the latest values
        const currentOutputLanguage = outputLanguageRef.current;
        const currentUserId = userIdRef.current;
        
        console.log('📤 Sending for translation:', {
          text: finalTranscript.trim(),
          inputLanguage: inputLanguage,
          outputLanguage: currentOutputLanguage,
          userId: currentUserId
        });

        // Send to translation service via WebSocket
        if (socket && socket.connected) {
          socket.emit('translateMessage', {
            text: finalTranscript.trim(),
            inputLanguage: inputLanguage,
            outputLanguage: currentOutputLanguage,
          });
        } else {
          console.error('❌ Socket not connected!');
        }
      }
    };

    recognitionRef.current.onerror = (event) => {
      console.error('Speech recognition error:', event.error);
      
      if (event.error === 'no-speech') {
        console.log('No speech detected');
      } else if (event.error === 'network') {
        alert('Network error. Please check your internet connection.');
      } else if (event.error === 'not-allowed') {
        alert('Microphone access denied. Please allow microphone access.');
        setIsRecording(false);
      }
    };

    recognitionRef.current.onend = () => {
      console.log('Speech recognition ended');
      
      if (isRecording) {
        try {
          recognitionRef.current.start();
          console.log('🔄 Recognition restarted');
        } catch (error) {
          console.error('Error restarting recognition:', error);
        }
      }
    };

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    };
  }, [inputLanguage, isRecording, socket, dispatch]);

  const startRecording = () => {
    if (!isSupported) {
      alert('Speech recognition is not supported in your browser. Please use Chrome, Edge, or Safari.');
      return;
    }

    console.log('\n=== STARTING RECORDING ===');
    console.log('Input Language:', inputLanguage);
    console.log('Output Language:', outputLanguageRef.current);
    console.log('User ID:', userIdRef.current);
    
    try {
      recognitionRef.current.lang = inputLanguage;
      recognitionRef.current.start();
      setIsRecording(true);
      setTranscription('');
      console.log('=== RECORDING STARTED ===\n');
    } catch (error) {
      console.error('Error starting recognition:', error);
      alert('Error starting speech recognition: ' + error.message);
    }
  };

  const stopRecording = () => {
    console.log('\n=== STOPPING RECORDING ===');
    
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      setIsRecording(false);
      setTranscription('');
      console.log('=== RECORDING STOPPED ===\n');
    }
  };

  const toggleRecording = () => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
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
      {/* Debug Info */}
        <div className="bg-blue-50 border border-blue-200 rounded px-3 py-2 text-xs">
        <strong>Debug:</strong> Input: {inputLanguage} → Output: {outputLanguage} | 
        User: {userId || 'Connecting...'} | 
        Session: {userSession.getUserId() || 'No session'} |
        Connected: {isConnected ? '✅' : '❌'} |
        Sockets: {userSession.getSocket()?.connected ? '✅' : '❌'}
      </div>

      {/* Language Selection - Collapsible */}
      <div className="language-selector-container">
        <button
          onClick={toggleLanguageExpanded}
          disabled={isRecording}
          className={`w-full flex items-center justify-between p-4 border border-gray-300 rounded-lg transition-all ${
            isRecording ? 'bg-gray-100 opacity-50 cursor-not-allowed' : 'bg-gray-50 hover:bg-gray-100 cursor-pointer'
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
                disabled={isRecording}
                className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed text-sm"
              />
            </div>

            <select
              value={inputLanguage}
              onChange={handleLanguageChange}
              disabled={isRecording}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed text-sm"
              size={5}
            >
              {filteredLanguages.length > 0 ? (
                filteredLanguages.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name}
                  </option>
                ))
              ) : (
                <option disabled>No languages found</option>
              )}
            </select>
            
            {searchQuery && (
              <p className="text-xs text-gray-500 mt-2">
                Showing {filteredLanguages.length} of {languages.length} languages
              </p>
            )}
          </div>
        )}
      </div>

      {/* Messages Display */}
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
          {messages.length === 0 && !isRecording && (
            <p className="text-gray-400 italic text-center py-8 text-sm">
              Start recording to begin...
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
          
          {isRecording && transcription && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
              <div className="flex items-center space-x-2 mb-1">
                <div className="w-2 h-2 bg-yellow-500 rounded-full animate-pulse"></div>
                <span className="text-xs text-yellow-700 font-medium">Listening...</span>
              </div>
              <p className="text-gray-700 italic text-sm">{transcription}</p>
            </div>
          )}

          {isRecording && !transcription && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3">
              <div className="flex items-center space-x-2">
                <Activity className="w-4 h-4 text-green-600 animate-pulse" />
                <span className="text-xs text-green-700 font-medium">
                  Ready to listen... Start speaking
                </span>
              </div>
            </div>
          )}
          
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Recording Control */}
      <div className="flex flex-col items-center space-y-3">
        <button
          onClick={toggleRecording}
          className={`relative flex items-center justify-center w-16 h-16 rounded-full transition-all ${
            isRecording
              ? 'bg-red-500 hover:bg-red-600 shadow-lg shadow-red-500/50'
              : 'bg-blue-600 hover:bg-blue-700'
          } hover:scale-105 shadow-lg`}
        >
          {isRecording ? (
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
        
        <p className="text-xs text-gray-600 font-medium">
          {isRecording ? 'Recording... Click to stop' : 'Click to start recording'}
        </p>
      </div>
    </div>
  );
};

export default InputText;