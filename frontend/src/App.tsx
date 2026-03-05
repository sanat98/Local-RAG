import { useState, useEffect } from 'react';
import axios from 'axios';
import {
  Plus,
  MessageSquare,
  BookOpen,
  Send,
  Upload,
  X,
  FileText,
  Search
} from 'lucide-react';

interface Topic {
  topic_name: string;
}

interface QAItem {
  question: string;
  answer: string;
}

function App() {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  const [qaHistory, setQaHistory] = useState<QAItem[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newTopicName, setNewTopicName] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isQuerying, setIsQuerying] = useState(false);

  useEffect(() => {
    fetchTopics();
  }, []);

  useEffect(() => {
    if (selectedTopic) {
      fetchQAHistory(selectedTopic);
    }
  }, [selectedTopic]);

  const fetchTopics = async () => {
    try {
      const response = await axios.get('http://localhost:8000/topics');
      console.log(response.data);
      setTopics(response?.data?.topics);
    } catch (error) {
      console.error('Error fetching topics:', error);
    }
  };

  const fetchQAHistory = async (topicName: string) => {
    setIsLoadingHistory(true);
    try {
      const response = await axios.get(`http://localhost:8000/qa-history?topic_filter=${topicName}`);
      setQaHistory(response?.data?.history);
    } catch (error) {
      console.error('Error fetching QA history:', error);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTopicName || !selectedFile) return;

    setIsUploading(true);
    const formData = new FormData();
    formData.append('topic_name', newTopicName);
    formData.append('file', selectedFile);

    try {
      await axios.post('http://localhost:8000/upload-pdf', formData);
      setIsModalOpen(false);
      setNewTopicName('');
      setSelectedFile(null);
      fetchTopics();
    } catch (error) {
      console.error('Error uploading pdf:', error);
    } finally {
      setIsUploading(false);
    }
  };

  const handleSendMessage = async () => {
    if (!selectedTopic || !chatInput.trim() || isQuerying) return;

    setIsQuerying(true);
    try {
      await axios.post('http://localhost:8000/query', {
        query: chatInput,
        topic_name: selectedTopic
      });
      setChatInput('');
      fetchQAHistory(selectedTopic);
    } catch (error) {
      console.error('Error sending query:', error);
    } finally {
      setIsQuerying(false);
    }
  };

  return (
    <div className="flex h-screen bg-slate-50 font-sans text-slate-900">
      {/* Sidebar */}
      <aside className="w-80 bg-white border-r border-slate-200 flex flex-col shadow-sm">
        <div className="p-6 border-b border-slate-100">
          <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
            LOCAL RAG
          </h1>
          <p className="text-sm text-slate-500 mt-1">Select a topic to start chatting</p>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {topics?.map((topic) => (
            <button
              key={topic?.topic_name}
              onClick={() => setSelectedTopic(topic.topic_name)}
              className={`w-full flex items-center px-4 py-3 rounded-xl transition-all duration-200 group ${selectedTopic === topic.topic_name
                ? 'bg-blue-600 text-white shadow-md shadow-blue-200'
                : 'text-slate-600 hover:bg-slate-100'
                }`}
            >
              <BookOpen className={`w-5 h-5 mr-3 ${selectedTopic === topic.topic_name ? 'text-white' : 'text-slate-400 group-hover:text-blue-500'
                }`} />
              <span className="font-medium truncate">{topic.topic_name}</span>
            </button>
          ))}
          {topics?.length === 0 && (
            <div className="text-center py-10">
              <p className="text-sm text-slate-400">No topics found</p>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-100">
          <button
            onClick={() => setIsModalOpen(true)}
            className="w-full flex items-center justify-center px-4 py-3 bg-slate-900 text-white rounded-xl hover:bg-slate-800 transition-colors duration-200 font-semibold"
          >
            <Plus className="w-5 h-5 mr-2" />
            New Topic
          </button>
        </div>
      </aside>

      {/* Main Screen */}
      <main className="flex-1 flex flex-col min-w-0 bg-white">
        {/* Header */}
        <header className="h-20 border-b border-slate-100 flex items-center px-8 bg-white/80 backdrop-blur-md sticky top-0 z-10">
          <div className="flex-1">
            {selectedTopic ? (
              <div>
                <h2 className="text-xl font-bold text-slate-800 flex items-center">
                  <span className="w-2 h-2 bg-green-500 rounded-full mr-3 animate-pulse"></span>
                  {selectedTopic}
                </h2>
                <p className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Active Session</p>
              </div>
            ) : (
              <h2 className="text-xl font-medium text-slate-400">Select a topic to view history</h2>
            )}
          </div>
          <div className="flex items-center space-x-4">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search history..."
                className="pl-10 pr-4 py-2 bg-slate-100 border-none rounded-full text-sm focus:ring-2 focus:ring-blue-500 w-64 transition-all duration-200"
              />
            </div>
          </div>
        </header>

        {/* QA History */}
        <div className="flex-1 overflow-y-auto p-8 space-y-8">
          {!selectedTopic ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto">
              <div className="w-20 h-20 bg-blue-50 rounded-3xl flex items-center justify-center mb-6">
                <MessageSquare className="w-10 h-10 text-blue-500" />
              </div>
              <h3 className="text-2xl font-bold text-slate-800 mb-2">Welcome Back!</h3>
              <p className="text-slate-500 leading-relaxed">
                Choose a topic from the sidebar to view your previous Q&A history or register a new topic to get started.
              </p>
            </div>
          ) : isLoadingHistory ? (
            <div className="flex flex-col items-center justify-center h-full">
              <div className="w-10 h-10 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin mb-4"></div>
              <p className="text-slate-500 font-medium">Loading conversation...</p>
            </div>
          ) : qaHistory.length === 0 ? (
            <div className="text-center py-20 bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200">
              <p className="text-slate-400 font-medium">No history yet for this topic. Ask your first question below!</p>
            </div>
          ) : (
            qaHistory.map((item, index) => (
              <div key={index} className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                {/* User Question */}
                <div className="flex justify-end pr-4">
                  <div className="max-w-[80%] bg-blue-600 text-white rounded-2xl rounded-tr-none p-5 shadow-lg shadow-blue-100">
                    <p className="text-sm font-semibold mb-1 opacity-70">Query</p>
                    <p className="leading-relaxed">{item?.question}</p>
                  </div>
                </div>
                {/* Assistant Answer */}
                <div className="flex justify-start pl-4">
                  <div className="max-w-[85%] bg-white border border-slate-200 rounded-2xl rounded-tl-none p-6 shadow-sm">
                    <div className="flex items-center mb-3">
                      <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center mr-3">
                        <Plus className="w-4 h-4 text-blue-600" />
                      </div>
                      <p className="text-sm font-bold text-slate-800 uppercase tracking-tight">Response</p>
                    </div>
                    <p className="text-slate-700 leading-relaxed text-[15px]">{item?.answer}</p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Chat Input */}
        <div className="p-6 border-t border-slate-100">
          <div className="max-w-4xl mx-auto relative group">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
              disabled={!selectedTopic || isQuerying}
              placeholder={selectedTopic ? `Ask about ${selectedTopic}...` : "Select a topic to start typing..."}
              className="w-full pl-6 pr-16 py-4 bg-slate-100 border-2 border-transparent rounded-2xl focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-100 outline-none transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
            />
            <button
              onClick={handleSendMessage}
              disabled={!selectedTopic || !chatInput.trim() || isQuerying}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed transition-all duration-200 shadow-lg shadow-blue-200 active:scale-95 flex items-center justify-center min-w-[44px] min-h-[44px]"
            >
              {isQuerying ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
              ) : (
                <Send className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>
      </main>

      {/* Upload Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-300">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
            <div className="px-8 py-6 border-b border-slate-100 flex justify-between items-center">
              <div>
                <h3 className="text-xl font-bold text-slate-800">Register New Topic</h3>
                <p className="text-sm text-slate-500">Upload a PDF to create a new knowledge base</p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-2 hover:bg-slate-100 rounded-full text-slate-400 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpload} className="p-8 space-y-6">
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700 ml-1">Topic Name</label>
                <input
                  type="text"
                  required
                  value={newTopicName}
                  onChange={(e) => setNewTopicName(e.target.value)}
                  placeholder="e.g., Quantum Physics, Employee Manual"
                  className="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-blue-100 focus:border-blue-500 transition-all outline-none"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700 ml-1">Source Document (PDF)</label>
                <div className="relative">
                  <input
                    type="file"
                    required
                    accept=".pdf"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                    className="hidden"
                    id="pdf-upload"
                  />
                  <label
                    htmlFor="pdf-upload"
                    className="flex flex-col items-center justify-center w-full h-40 border-2 border-dashed border-slate-200 rounded-2xl cursor-pointer hover:border-blue-400 hover:bg-blue-50/30 transition-all"
                  >
                    {selectedFile ? (
                      <div className="flex flex-col items-center text-blue-600">
                        <FileText className="w-10 h-10 mb-2" />
                        <span className="font-semibold text-center px-4 truncate max-w-full">
                          {selectedFile.name}
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center text-slate-400">
                        <Upload className="w-10 h-10 mb-2" />
                        <span className="font-medium">Click to select PDF or drag and drop</span>
                        <span className="text-xs mt-1">Maximum file size: 10MB</span>
                      </div>
                    )}
                  </label>
                </div>
              </div>

              <div className="pt-2 flex space-x-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 py-3.5 px-4 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploading}
                  className="flex-[2] py-3.5 px-4 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 shadow-lg shadow-blue-200 transition-all disabled:opacity-50 flex items-center justify-center"
                >
                  {isUploading ? (
                    <>
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin mr-2"></div>
                      Uploading...
                    </>
                  ) : (
                    'Register Topic'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
