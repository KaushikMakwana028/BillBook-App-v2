import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AppAlertModal } from '../components/AppAlertModal';

const AlertContext = createContext(null);

export function AlertProvider({ children }) {
  const [alertState, setAlertState] = useState({
    visible: false,
    type: 'info',
    icon: null,
    title: '',
    message: '',
    buttons: [],
    dismissible: true,
  });

  const hideAlert = useCallback(() => {
    setAlertState((prev) => ({ ...prev, visible: false }));
  }, []);

  const showAlert = useCallback((options = {}) => {
    setAlertState({
      visible: true,
      type: options.type || 'info',
      icon: options.icon || null,
      title: options.title || '',
      message: options.message || '',
      buttons: Array.isArray(options.buttons) ? options.buttons : [],
      dismissible: options.dismissible !== undefined ? Boolean(options.dismissible) : true,
    });
  }, []);

  const value = useMemo(
    () => ({ showAlert, hideAlert }),
    [showAlert, hideAlert]
  );

  return (
    <AlertContext.Provider value={value}>
      {children}
      <AppAlertModal alertState={alertState} onDismiss={hideAlert} />
    </AlertContext.Provider>
  );
}

export const useAppAlert = () => useContext(AlertContext);
