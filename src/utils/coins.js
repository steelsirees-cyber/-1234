let localBalance = 0;

export const getBalance = () => {
  return localBalance;
};

export const setBalance = (amount) => {
  localBalance = amount;
};

export const addCoins = (amount) => {
  localBalance += amount;
  return localBalance;
};

export const deductCoins = (amount) => {
  if (localBalance >= amount) {
    localBalance -= amount;
    return localBalance;
  }
  return false;
};
