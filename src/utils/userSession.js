class UserSession {
  constructor() {
    this.userId = this.getStoredUserId();
    this.socket = null;
    this.listeners = [];
  }

  setUserId(id) {
    this.userId = id;
    this.storeUserId(id);
    this.notifyListeners();
  }

  getUserId() {
    return this.userId;
  }

  setSocket(socket) {
    this.socket = socket;
  }

  getSocket() {
    return this.socket;
  }

  addListener(listener) {
    this.listeners.push(listener);
  }

  removeListener(listener) {
    this.listeners = this.listeners.filter(l => l !== listener);
  }

  notifyListeners() {
    this.listeners.forEach(listener => listener(this.userId));
  }

  // Store user ID in localStorage for persistence
  storeUserId(userId) {
    try {
      localStorage.setItem('translation_userId', userId);
    } catch (error) {
      console.warn('Could not store user ID in localStorage:', error);
    }
  }

  // Get stored user ID from localStorage
  getStoredUserId() {
    try {
      return localStorage.getItem('translation_userId');
    } catch (error) {
      console.warn('Could not retrieve user ID from localStorage:', error);
      return null;
    }
  }

  clear() {
    this.userId = null;
    this.socket = null;
    this.listeners = [];
    try {
      localStorage.removeItem('translation_userId');
    } catch (error) {
      console.warn('Could not clear user ID from localStorage:', error);
    }
  }
}

// Create a singleton instance
export const userSession = new UserSession();