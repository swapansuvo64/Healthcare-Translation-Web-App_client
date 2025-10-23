import { useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { clearError, clearMessage } from '../store/slices/authSlice';
import { CheckCircle, XCircle, X } from 'lucide-react';

const Message = () => {
  const dispatch = useDispatch();
  const { error, message } = useSelector((state) => state.auth);

  useEffect(() => {
    if (error || message) {
      const timer = setTimeout(() => {
        if (error) dispatch(clearError());
        if (message) dispatch(clearMessage());
      }, 5000);

      return () => clearTimeout(timer);
    }
  }, [error, message, dispatch]);

  if (!error && !message) return null;

  const isError = !!error;

  return (
    <div className={`fixed top-4 right-4 z-50 max-w-sm w-full ${
      isError ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200'
    } border rounded-lg shadow-lg p-4 transition-all duration-300`}>
      <div className="flex items-start">
        <div className="flex-shrink-0">
          {isError ? (
            <XCircle className="w-5 h-5 text-red-400" />
          ) : (
            <CheckCircle className="w-5 h-5 text-green-400" />
          )}
        </div>
        <div className="ml-3 flex-1">
          <p className={`text-sm font-medium ${
            isError ? 'text-red-800' : 'text-green-800'
          }`}>
            {isError ? error : message}
          </p>
        </div>
        <button
          onClick={() => isError ? dispatch(clearError()) : dispatch(clearMessage())}
          className="ml-4 flex-shrink-0"
        >
          <X className={`w-4 h-4 ${isError ? 'text-red-400' : 'text-green-400'}`} />
        </button>
      </div>
    </div>
  );
};

export default Message;