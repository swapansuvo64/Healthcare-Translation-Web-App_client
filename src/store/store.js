import { configureStore } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import translationReducer from './slices/translationSlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    translation: translationReducer,
  },
});