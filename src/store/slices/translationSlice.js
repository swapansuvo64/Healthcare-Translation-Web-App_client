import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  inputLanguage: 'en-US',
  outputLanguage: 'en-US',
  messages: [],
  isConnected: false,
};

const translationSlice = createSlice({
  name: 'translation',
  initialState,
  reducers: {
    setInputLanguage: (state, action) => {
      state.inputLanguage = action.payload;
    },
    setOutputLanguage: (state, action) => {
      state.outputLanguage = action.payload;
    },
    addMessage: (state, action) => {
      state.messages.push(action.payload);
    },
    clearMessages: (state) => {
      state.messages = [];
    },
    setConnected: (state, action) => {
      state.isConnected = action.payload;
    },
  },
});

export const {
  setInputLanguage,
  setOutputLanguage,
  addMessage,
  clearMessages,
  setConnected,
} = translationSlice.actions;

export default translationSlice.reducer;