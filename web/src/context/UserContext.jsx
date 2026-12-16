import React, { createContext, useContext, useReducer } from 'react';
import { getStoredUser } from '../helpers/utils';

const initialState = {
  user: getStoredUser(),
};

function reducer(state, action) {
  switch (action.type) {
    case 'login':
      return { ...state, user: action.payload };
    case 'logout':
      return { ...state, user: null };
    default:
      return state;
  }
}

export const UserContext = createContext({
  state: initialState,
  dispatch: () => null,
});

export function UserProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  return (
    <UserContext.Provider value={[state, dispatch]}>
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  return useContext(UserContext);
}
