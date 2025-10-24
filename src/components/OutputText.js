import { useState, useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Copy, Download, Globe, Search, CheckCircle, ChevronDown, ChevronUp, Volume2 } from 'lucide-react';
import { setOutputLanguage } from '../store/slices/translationSlice';
import io from 'socket.io-client';
import { languages } from './languages';
import { userSession } from '../utils/userSession';

const OutputText = () => {
  const dispatch = useDispatch();
  const { outputLanguage, inputLanguage } = useSelector((state) => state.translation);
  
  const [translations, setTranslations] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [socket, setSocket] = useState(null);
  const [copySuccess, setCopySuccess] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [isLanguageExpanded, setIsLanguageExpanded] = useState(false);
  const [filteredLanguages, setFilteredLanguages] = useState(languages);
  const [speakingId, setSpeakingId] = useState(null); 
  const [userId, setUserId] = useState(null);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    const handleUserSessionUpdate = (newUserId) => {
      console.log('🔄 OutputText: User session updated:', newUserId);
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


  // Text-to-speech function
  const speakText = (text, languageCode, translationId) => {
    if (speakingId) {
      window.speechSynthesis.cancel();
      if (speakingId === translationId) {
        setSpeakingId(null);
        return;
      }
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = languageCode;
    utterance.rate = 0.9;
    utterance.pitch = 1;
    utterance.volume = 1;

    const voices = window.speechSynthesis.getVoices();
    const preferredVoice = voices.find(voice => 
      voice.lang.startsWith(languageCode) || 
      voice.lang.includes(languageCode)
    );
    
    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }

    utterance.onstart = () => {
      setSpeakingId(translationId);
    };

    utterance.onend = () => {
      setSpeakingId(null);
    };

    utterance.onerror = (event) => {
      console.error('Speech synthesis error:', event);
      setSpeakingId(null);
      alert('Unable to read the text aloud. Please try again.');
    };

    window.speechSynthesis.speak(utterance);
  };

  // Stop speech function
  const stopSpeech = () => {
    window.speechSynthesis.cancel();
    setSpeakingId(null);
  };

  // Clean up speech synthesis on component unmount
  useEffect(() => {
    return () => {
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [translations]);

  // Filter languages based on search query
  useEffect(() => {
    const filtered = languages.filter(lang =>
      lang.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lang.code.toLowerCase().includes(searchQuery.toLowerCase())
    );
    setFilteredLanguages(filtered);
  }, [searchQuery]);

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

  // Initialize WebSocket connection and session
  useEffect(() => {
    console.log('🔌 OutputText: Initializing WebSocket connection...');
    
    const existingUserId = userSession.getUserId();
    console.log('📋 Existing user ID for Output:', existingUserId);
    
    const newSocket = io('https://test.anylab.co.in', {
      auth: {
        userId: existingUserId
      }
    });
    
    setSocket(newSocket);

    newSocket.on('connect', () => {
      console.log('✅ OutputText: Connected to translation server with socket ID:', newSocket.id);
      setIsConnected(true);
    });

    // Listen for user connection confirmation
    newSocket.on('userConnected', (data) => {
      console.log('🎯 OutputText: User ID assigned:', data.userId);
      setUserId(data.userId);
      userSession.setUserId(data.userId);
      
      // Start translation session when we have the user ID
      newSocket.emit('startTranslationSession', {
        inputLanguage: inputLanguage,
        outputLanguage: outputLanguage
      });
    });

    // Listen for translations
    newSocket.on('translation', (data) => {
      console.log('📨 OutputText: Translation received:', data);
      console.log('   Original:', data.originalText);
      console.log('   Translated:', data.translatedText);
      
      const newTranslation = {
        id: Date.now() + Math.random(),
        originalText: data.originalText,
        translatedText: data.translatedText,
        inputLanguage: data.inputLanguage,
        outputLanguage: data.outputLanguage,
        timestamp: new Date(data.timestamp).toLocaleTimeString(),
      };
      
      setTranslations((prev) => [...prev, newTranslation]);
    });

    // Listen for errors
    newSocket.on('translationError', (error) => {
      console.error('❌ OutputText: Translation error:', error);
      alert('Translation failed: ' + error.message);
    });

    newSocket.on('disconnect', () => {
      console.log('❌ OutputText: Disconnected from translation server');
      setIsConnected(false);
      setUserId(null);
    });

    // Cleanup on component unmount
    return () => {
      if (newSocket) {
        newSocket.emit('endTranslationSession');
        newSocket.disconnect();
      }
    };
  }, []);

  // Update output language when it changes
  useEffect(() => {
    if (socket && isConnected) {
      console.log('🔄 OutputText: Updating output language to:', outputLanguage);
      socket.emit('updateOutputLanguage', {
        outputLanguage: outputLanguage
      });
    }
  }, [outputLanguage, socket, isConnected]);

  // Update session when input language changes
  useEffect(() => {
    if (socket && isConnected && userId) {
      console.log('🔄 OutputText: Restarting session with input language:', inputLanguage);
      socket.emit('startTranslationSession', {
        inputLanguage: inputLanguage,
        outputLanguage: outputLanguage
      });
    }
  }, [inputLanguage, socket, isConnected, userId]);

  const handleCopy = () => {
    const allTranslations = translations
      .map(t => t.translatedText)
      .join('\n\n');
    
    navigator.clipboard.writeText(allTranslations);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
  };

  const handleDownload = () => {
    const content = translations
      .map(t => `[${t.timestamp}] ${t.translatedText}`)
      .join('\n\n');
    
    const element = document.createElement('a');
    const file = new Blob([content], { type: 'text/plain' });
    element.href = URL.createObjectURL(file);
    element.download = `translations-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  const clearTranslations = () => {
    setTranslations([]);
    stopSpeech();
  };

  const handleLanguageSelect = (langCode) => {
    console.log('🔄 OutputText: Output language changed to:', langCode);
    dispatch(setOutputLanguage(langCode));
    setIsLanguageExpanded(false);
    setSearchQuery('');
  };

  const toggleLanguageExpanded = () => {
    setIsLanguageExpanded(!isLanguageExpanded);
    if (!isLanguageExpanded) {
      setSearchQuery('');
    }
  };

  const getCurrentLanguageName = () => {
    const currentLang = languages.find(lang => lang.code === outputLanguage);
    return currentLang ? currentLang.name : outputLanguage;
  };

  return (
    <div className="space-y-4">
      {/* Connection Status */}
    <div className={`text-xs font-medium px-3 py-1 rounded-full ${isConnected ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
        {isConnected ? `✅ Connected ${userId ? `(User: ${userId})` : ''}` : '❌ Disconnected'}
      </div>

      {/* Language Selection - Collapsible */}
      <div className="language-selector-container">
        <button
          onClick={toggleLanguageExpanded}
          className={`w-full flex items-center justify-between p-4 border border-gray-300 rounded-lg transition-all ${
            isLanguageExpanded ? 'bg-gray-100 rounded-b-none border-b-0' : 'bg-gray-50 hover:bg-gray-100'
          } cursor-pointer`}
        >
          <div className="flex items-center space-x-3">
            <Globe className="w-5 h-5 text-gray-600" />
            <div className="text-left">
              <div className="text-sm font-semibold text-gray-700">Output Language</div>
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
                className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent text-sm"
              />
            </div>

            <div className="max-h-48 overflow-y-auto border border-gray-300 rounded-lg">
              {filteredLanguages.length > 0 ? (
                filteredLanguages.map((lang) => (
                  <button
                    key={lang.code}
                    onClick={() => handleLanguageSelect(lang.code)}
                    className={`w-full text-left px-3 py-2 hover:bg-green-50 transition-colors text-sm ${
                      outputLanguage === lang.code ? 'bg-green-100 text-green-800 font-medium' : 'text-gray-700'
                    } ${filteredLanguages.indexOf(lang) === 0 ? 'rounded-t-lg' : ''} ${
                      filteredLanguages.indexOf(lang) === filteredLanguages.length - 1 ? 'rounded-b-lg' : ''
                    }`}
                  >
                    {lang.name}
                  </button>
                ))
              ) : (
                <div className="px-3 py-2 text-sm text-gray-500 text-center">
                  No languages found
                </div>
              )}
            </div>
            
            {searchQuery && (
              <p className="text-xs text-gray-500 mt-2">
                Showing {filteredLanguages.length} of {languages.length} languages
              </p>
            )}
          </div>
        )}
      </div>

      {/* Translations Display */}
      <div className="bg-gray-50 border border-gray-300 rounded-lg p-4 min-h-[300px] max-h-[300px] overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-700">Translations:</h3>
          {translations.length > 0 && (
            <button
              onClick={clearTranslations}
              className="text-xs text-red-500 hover:text-red-700 underline"
            >
              Clear All
            </button>
          )}
        </div>
        
        <div className="space-y-3">
          {translations.length === 0 ? (
            <div className="text-center py-8">
              <div className="text-gray-400 mb-2">
                <Globe className="w-8 h-8 mx-auto" />
              </div>
              <p className="text-gray-400 italic text-sm">
                {isConnected ? 'Translations will appear here...' : 'Connecting to server...'}
              </p>
            </div>
          ) : (
            translations.map((translation) => (
              <div
                key={translation.id}
                className="bg-white border border-gray-200 rounded-lg p-3 shadow-sm"
              >
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center space-x-2">
                    <span className="text-xs text-gray-500 font-medium">
                      {languages.find(l => l.code === translation.inputLanguage)?.name || translation.inputLanguage}
                    </span>
                    <span className="text-xs text-gray-400">→</span>
                    <span className="text-xs text-green-600 font-medium">
                      {languages.find(l => l.code === translation.outputLanguage)?.name || translation.outputLanguage}
                    </span>
                  </div>
                  <span className="text-xs text-gray-400">{translation.timestamp}</span>
                </div>
                
                <div className="space-y-2">
                  <div className="text-xs text-gray-600 bg-gray-50 p-2 rounded border">
                    <strong>Original:</strong> {translation.originalText}
                  </div>
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <p className="text-gray-800 text-sm font-medium">
                        {translation.translatedText}
                      </p>
                    </div>
                    <button
                      onClick={() => speakText(translation.translatedText, translation.outputLanguage, translation.id)}
                      className={`ml-2 p-1 rounded transition-colors ${
                        speakingId === translation.id 
                          ? 'bg-red-100 text-red-600 hover:bg-red-200' 
                          : 'bg-green-100 text-green-600 hover:bg-green-200'
                      }`}
                      title={speakingId === translation.id ? 'Stop reading' : 'Read aloud'}
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Action Buttons */}
      {translations.length > 0 && (
        <div className="flex space-x-3">
          <button
            onClick={handleCopy}
            className="flex-1 flex items-center justify-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white py-2 px-4 rounded-lg transition-colors shadow-sm"
          >
            {copySuccess ? (
              <CheckCircle className="w-4 h-4" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            <span className="text-sm font-medium">
              {copySuccess ? 'Copied!' : 'Copy All'}
            </span>
          </button>
          
          <button
            onClick={handleDownload}
            className="flex-1 flex items-center justify-center space-x-2 bg-green-600 hover:bg-green-700 text-white py-2 px-4 rounded-lg transition-colors shadow-sm"
          >
            <Download className="w-4 h-4" />
            <span className="text-sm font-medium">Download</span>
          </button>
        </div>
      )}
    </div>
  );
};

export default OutputText;