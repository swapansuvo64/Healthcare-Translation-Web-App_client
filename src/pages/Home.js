import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { logout } from '../store/slices/authSlice';
import InputText from '../components/InputText';
import OutputText from '../components/OutputText';
import { LogOut, User, Languages } from 'lucide-react';

const Home = () => {
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);

const [isOpen, setIsOpen] = useState(false);
  const handleLogout = () => {
    dispatch(logout());
  };




  return (
    <div className="min-h-screen bg-gradient-to-br from-[#dae4fb] to-[#e7f7e3]">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-3">
              <Languages className="w-8 h-8 text-[#1e3565]" />
              <div>
                <h1 className=" text-[14px] sm:text-2xl font-bold text-[#1e3565]">Healthcare Translation Web App with Generative AI</h1>

              </div>
            </div>

            <div className="flex items-center space-x-4 relative">
      {/* Desktop: always show icon + name */}
      <div className="hidden sm:flex items-center space-x-2 text-gray-700">
        <User className="w-5 h-5" />
        <span className="font-medium">{user?.username}</span>
      </div>

      {/* Mobile: show icon only */}
      <div className="flex sm:hidden">
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="text-gray-700"
        >
          <User className="w-5 h-5" />
        </button>

        {isOpen && (
          <div className="absolute top-10 right-0 bg-white shadow-lg rounded-lg py-2 w-40 z-50">
            <div className="flex items-center px-4 py-2 text-gray-700 border-b">
              <User className="w-5 h-5 mr-2" />
              <span className="font-medium">{user?.username}</span>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center w-full px-4 py-2 text-gray-700 hover:bg-gray-100"
            >
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </button>
          </div>
        )}
      </div>

      {/* Logout button for desktop */}
      <button
        onClick={handleLogout}
        className="hidden sm:flex items-center space-x-2 bg-[#1e3565] text-white px-4 py-2 rounded-lg hover:bg-[#15274d] transition-colors"
      >
        <LogOut className="w-4 h-4" />
        <span>Logout</span>
      </button>
    </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Input Section */}
          <div className="bg-white rounded-lg shadow-lg p-6">
            <div className="flex items-center space-x-2 mb-4">
              <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
              <h2 className="text-xl font-semibold text-[#1e3565]">Input (Speech)</h2>
            </div>
            <InputText />
          </div>

          {/* Output Section */}
          <div className="bg-white rounded-lg shadow-lg p-6">
            <div className="flex items-center space-x-2 mb-4">
              <div className="w-2 h-2 bg-green-500 rounded-full"></div>
              <h2 className="text-xl font-semibold text-[#1e3565]">Output (Translation)</h2>
            </div>
            <OutputText />
          </div>
        </div>


      </main>
    </div>
  );
};

export default Home;