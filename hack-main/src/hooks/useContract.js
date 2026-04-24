import { useState, useEffect, useCallback } from 'react';
import { connectWallet, getContract, shortAddress, LOCALHOST_CHAIN_ID } from '../utils/blockchain';

export function useContract() {
  const [state, setState] = useState({
    signer: null,
    provider: null,
    contract: null,
    address: '',
    isConnected: false,
    isCorrectNetwork: false,
    isLoading: false,
    error: null,
  });

  const connect = useCallback(async () => {
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const { signer, address, provider } = await connectWallet();
      const contract = getContract(signer);
      const network = await provider.getNetwork();
      const isCorrectNetwork = network.chainId === BigInt(parseInt(LOCALHOST_CHAIN_ID, 16));

      setState({
        signer,
        provider,
        contract,
        address,
        isConnected: true,
        isCorrectNetwork,
        isLoading: false,
        error: null,
      });
    } catch (err) {
      setState((s) => ({
        ...s,
        isLoading: false,
        error: err.message,
      }));
    }
  }, []);

  const disconnect = useCallback(() => {
    setState({
      signer: null,
      provider: null,
      contract: null,
      address: '',
      isConnected: false,
      isCorrectNetwork: false,
      isLoading: false,
      error: null,
    });
  }, []);

  // Listen for account/chain changes
  useEffect(() => {
    if (!window.ethereum) return;

    const handleAccountsChanged = (accounts) => {
      if (accounts.length === 0) {
        disconnect();
      } else if (state.isConnected) {
        connect();
      }
    };

    const handleChainChanged = () => {
      if (state.isConnected) connect();
    };

    window.ethereum.on('accountsChanged', handleAccountsChanged);
    window.ethereum.on('chainChanged', handleChainChanged);

    return () => {
      window.ethereum.removeListener('accountsChanged', handleAccountsChanged);
      window.ethereum.removeListener('chainChanged', handleChainChanged);
    };
  }, [state.isConnected, connect, disconnect]);

  return {
    ...state,
    connect,
    disconnect,
    shortAddress: shortAddress(state.address),
  };
}
