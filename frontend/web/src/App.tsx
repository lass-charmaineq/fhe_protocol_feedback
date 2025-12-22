import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface FeedbackData {
  id: string;
  name: string;
  sentiment: number;
  rating: number;
  description: string;
  creator: string;
  timestamp: number;
  isVerified?: boolean;
  decryptedValue?: number;
  encryptedValueHandle?: string;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [feedbacks, setFeedbacks] = useState<FeedbackData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingFeedback, setCreatingFeedback] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending" as const, 
    message: "" 
  });
  const [newFeedbackData, setNewFeedbackData] = useState({ name: "", sentiment: "", rating: "", description: "" });
  const [selectedFeedback, setSelectedFeedback] = useState<FeedbackData | null>(null);
  const [decryptedSentiment, setDecryptedSentiment] = useState<number | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [showConnectPrompt, setShowConnectPrompt] = useState(false);
  const [userHistory, setUserHistory] = useState<string[]>([]);
  const [stats, setStats] = useState({ total: 0, verified: 0, avgSentiment: 0, avgRating: 0 });
  const [leaderboard, setLeaderboard] = useState<{address: string, count: number}[]>([]);

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting} = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) return;
      if (isInitialized) return;
      if (fhevmInitializing) return;
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed." 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };
    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadData();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };
    loadDataAndContract();
  }, [isConnected]);

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        console.warn('No contract available');
        setFeedbacks([]);
        return;
      }
      const businessIds = await contract.getAllBusinessIds();
      const feedbacksList: FeedbackData[] = [];
      const creatorCounts: Record<string, number> = {};
      let totalSentiment = 0;
      let totalRating = 0;
      let verifiedCount = 0;
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          const feedback: FeedbackData = {
            id: businessId,
            name: businessData.name,
            sentiment: 0,
            rating: Number(businessData.publicValue1) || 0,
            description: businessData.description,
            creator: businessData.creator,
            timestamp: Number(businessData.timestamp),
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0
          };
          if (businessData.isVerified && businessData.decryptedValue) {
            feedback.sentiment = Number(businessData.decryptedValue);
            totalSentiment += feedback.sentiment;
            verifiedCount++;
          }
          totalRating += feedback.rating;
          feedbacksList.push(feedback);
          creatorCounts[businessData.creator] = (creatorCounts[businessData.creator] || 0) + 1;
        } catch (e) {
          console.error('Error loading business data:', e);
        }
      }
      setFeedbacks(feedbacksList);
      const leaderboardData = Object.entries(creatorCounts)
        .map(([address, count]) => ({ address, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);
      setLeaderboard(leaderboardData);
      setStats({
        total: feedbacksList.length,
        verified: verifiedCount,
        avgSentiment: verifiedCount > 0 ? totalSentiment / verifiedCount : 0,
        avgRating: feedbacksList.length > 0 ? totalRating / feedbacksList.length : 0
      });
    } catch (e) {
      console.error('Failed to load data from blockchain:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data from blockchain" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setFeedbacks([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Please connect your wallet to submit feedback" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Please wait for FHEVM initialization to complete" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    setShowCreateModal(true);
  };

  const createFeedback = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized." 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    setCreatingFeedback(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Submitting encrypted feedback..." });
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract with signer");
      const sentimentValue = parseInt(newFeedbackData.sentiment) || 0;
      const businessId = `feedback-${Date.now()}`;
      const encryptedResult = await encrypt(contractAddress, address, sentimentValue);
      const tx = await contract.createBusinessData(
        businessId,
        newFeedbackData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        parseInt(newFeedbackData.rating) || 0,
        0,
        newFeedbackData.description
      );
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting for transaction confirmation..." });
      await tx.wait();
      setTransactionStatus({ visible: true, status: "success", message: "Feedback submitted successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      setUserHistory(prev => [...prev, `Submitted feedback: ${newFeedbackData.name}`]);
      await loadData();
      setShowCreateModal(false);
      setNewFeedbackData({ name: "", sentiment: "", rating: "", description: "" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected transaction") 
        ? "Transaction rejected" 
        : "Submission failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingFeedback(false); 
    }
  };

  const handleDecryptClick = async (feedbackId: string) => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Please connect your wallet to decrypt data" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized." 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    return await decryptData(feedbackId);
  };

  const decryptData = async (feedbackId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      const businessData = await contractRead.getBusinessData(feedbackId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified on-chain" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        return storedValue;
      }
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      const encryptedValueHandle = await contractRead.getEncryptedValue(feedbackId);
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(feedbackId, abiEncodedClearValues, decryptionProof)
      );
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying decryption on-chain..." });
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      await loadData();
      setUserHistory(prev => [...prev, `Decrypted feedback: ${feedbackId}`]);
      setTransactionStatus({ visible: true, status: "success", message: "Data decrypted and verified successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      return Number(clearValue);
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data is already verified on-chain" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        await loadData();
        return null;
      }
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed: " + (e.message || "Unknown error") 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const handleIsAvailable = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) throw new Error("Contract not available");
      const isAvailable = await contract.isAvailable();
      if (isAvailable) {
        setTransactionStatus({ visible: true, status: "success", message: "Contract is available!" });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
      }
    } catch (error) {
      setTransactionStatus({ visible: true, status: "error", message: "Contract check failed" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
    }
  };

  const renderFHEFlow = () => {
    return (
      <div className="fhe-flow">
        <div className="flow-step">
          <div className="step-icon">🔐</div>
          <div className="step-content">
            <h4>FHE Encryption</h4>
            <p>Sentiment score encrypted with FHE</p>
          </div>
        </div>
        <div className="flow-arrow">→</div>
        <div className="flow-step">
          <div className="step-icon">📝</div>
          <div className="step-content">
            <h4>On-chain Storage</h4>
            <p>Encrypted data stored on blockchain</p>
          </div>
        </div>
        <div className="flow-arrow">→</div>
        <div className="flow-step">
          <div className="step-icon">🔍</div>
          <div className="step-content">
            <h4>Privacy Analysis</h4>
            <p>Sentiment clustering without decryption</p>
          </div>
        </div>
        <div className="flow-arrow">→</div>
        <div className="flow-step">
          <div className="step-icon">✅</div>
          <div className="step-content">
            <h4>Verification</h4>
            <p>Proof submission for validation</p>
          </div>
        </div>
      </div>
    );
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Loading encrypted feedback system...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>Protocol Feedback FHE</h1>
        </div>
        <div className="header-actions">
          <button onClick={handleIsAvailable} className="check-btn">Check Contract</button>
          <button 
            onClick={handleCreateClick} 
            className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
            title={!isConnected ? "Connect wallet to create" : !isInitialized ? "FHEVM initializing..." : ""}
          >
            + Submit Feedback
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      {!isConnected && (
        <div className="connection-banner">
          <div className="banner-content">
            <span className="banner-icon">🔐</span>
            <div className="banner-text">
              <strong>Connect Your Wallet</strong> to initialize FHE SDK
            </div>
            <button 
              className="banner-close" 
              onClick={() => setShowConnectPrompt(false)}
            >
              ×
            </button>
          </div>
        </div>
      )}
      {showConnectPrompt && (
        <div className="modal-overlay">
          <div className="connect-prompt-modal">
            <div className="modal-header">
              <h2>Connect Wallet Required</h2>
              <button onClick={() => setShowConnectPrompt(false)} className="close-modal">&times;</button>
            </div>
            <div className="modal-body">
              <div className="connect-icon">🔐</div>
              <h3>Wallet Connection Required</h3>
              <p>To perform this action, you need to:</p>
              <div className="connect-steps">
                <div className="step">
                  <div className="step-number">1</div>
                  <div className="step-content">
                    <h4>Connect Your Wallet</h4>
                    <p>Connect your wallet using the button in the top right corner</p>
                  </div>
                </div>
                <div className="step">
                  <div className="step-number">2</div>
                  <div className="step-content">
                    <h4>Initialize FHE SDK</h4>
                    <p>FHEVM will automatically initialize after wallet connection</p>
                  </div>
                </div>
                <div className="step">
                  <div className="step-number">3</div>
                  <div className="step-content">
                    <h4>Start Interacting</h4>
                    <p>Submit feedback or decrypt encrypted data</p>
                  </div>
                </div>
              </div>
              <div className="wallet-connect-center">
                <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={() => setShowConnectPrompt(false)} className="cancel-btn">Cancel</button>
            </div>
          </div>
        </div>
      )}
      <div className="main-content-container">
        <div className="dashboard-section">
          <h2>Protocol Feedback Analytics</h2>
          <div className="dashboard-panels">
            <div className="panel glass-panel">
              <h3>Total Feedbacks</h3>
              <div className="stat-value">{stats.total}</div>
              <div className="stat-trend">Encrypted on-chain</div>
            </div>
            <div className="panel glass-panel">
              <h3>Verified Data</h3>
              <div className="stat-value">{stats.verified}/{stats.total}</div>
              <div className="stat-trend">FHE Decrypted</div>
            </div>
            <div className="panel glass-panel">
              <h3>Avg Sentiment</h3>
              <div className="stat-value">{stats.avgSentiment.toFixed(1)}/10</div>
              <div className="stat-trend">FHE Protected</div>
            </div>
            <div className="panel glass-panel">
              <h3>Avg Rating</h3>
              <div className="stat-value">{stats.avgRating.toFixed(1)}/10</div>
              <div className="stat-trend">Public Score</div>
            </div>
          </div>
          <div className="panel glass-panel full-width">
            <h3>FHE 🔐 Privacy Flow</h3>
            {renderFHEFlow()}
            {!isConnected && (
              <div className="fhe-requirements">
                <div className="requirement-item">
                  <span className="requirement-icon">⚠️</span>
                  <span className="requirement-text">Wallet connection required for encryption/decryption</span>
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="content-grid">
          <div className="content-column">
            <div className="proposals-section">
              <div className="section-header">
                <h2>Recent Feedbacks</h2>
                <div className="header-actions">
                  <button 
                    onClick={loadData} 
                    className="refresh-btn" 
                    disabled={isRefreshing}
                  >
                    {isRefreshing ? "Refreshing..." : "Refresh"}
                  </button>
                </div>
              </div>
              {!isConnected && (
                <div className="view-only-notice">
                  <div className="notice-icon">👀</div>
                  <div className="notice-content">
                    <h4>View Only Mode</h4>
                    <p>You are viewing data in read-only mode. Connect your wallet to enable:</p>
                    <ul>
                      <li>• Submitting encrypted feedback</li>
                      <li>• Decrypting sentiment scores</li>
                      <li>• Privacy rewards</li>
                    </ul>
                  </div>
                </div>
              )}
              <div className="proposals-list">
                {feedbacks.length === 0 ? (
                  <div className="no-proposals">
                    <p>No feedback found</p>
                    <button 
                      className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
                      onClick={handleCreateClick}
                      title={!isConnected ? "Connect wallet to create" : !isInitialized ? "FHEVM initializing..." : ""}
                    >
                      {!isConnected ? "Connect Wallet to Submit" : "Submit First Feedback"}
                    </button>
                  </div>
                ) : feedbacks.map((feedback, index) => (
                  <div 
                    className={`proposal-item ${selectedFeedback?.id === feedback.id ? "selected" : ""} ${feedback.isVerified ? "verified" : ""}`} 
                    key={index}
                    onClick={() => setSelectedFeedback(feedback)}
                  >
                    <div className="proposal-title">{feedback.name}</div>
                    <div className="proposal-meta">
                      <span>Rating: {feedback.rating}/10</span>
                      <span>Created: {new Date(feedback.timestamp * 1000).toLocaleDateString()}</span>
                    </div>
                    <div className="proposal-status">
                      Status: {feedback.isVerified ? "✅ Verified" : "🔓 Encrypted"}
                      {feedback.isVerified && feedback.decryptedValue && (
                        <span className="verified-amount">Sentiment: {feedback.decryptedValue}</span>
                      )}
                    </div>
                    <div className="proposal-creator">Creator: {feedback.creator.substring(0, 6)}...{feedback.creator.substring(38)}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="content-column">
            <div className="panel glass-panel">
              <h3>Top Contributors</h3>
              <div className="leaderboard">
                {leaderboard.map((item, index) => (
                  <div className="leaderboard-item" key={index}>
                    <div className="rank">{index + 1}</div>
                    <div className="address">{item.address.substring(0, 8)}...{item.address.substring(36)}</div>
                    <div className="count">{item.count} feedbacks</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="panel glass-panel">
              <h3>Sentiment Chart</h3>
              <div className="sentiment-chart">
                {feedbacks.filter(f => f.isVerified).slice(0, 5).map((feedback, index) => (
                  <div className="chart-bar" key={index}>
                    <div className="bar-label">{feedback.name.substring(0, 10)}</div>
                    <div className="bar-track">
                      <div 
                        className="bar-fill" 
                        style={{ width: `${(feedback.decryptedValue || 0) * 10}%` }}
                      >
                        <span className="bar-value">{feedback.decryptedValue}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            {userHistory.length > 0 && (
              <div className="panel glass-panel">
                <h3>Your History</h3>
                <div className="history-list">
                  {userHistory.slice(-5).reverse().map((item, index) => (
                    <div className="history-item" key={index}>
                      <div className="history-icon">📋</div>
                      <div className="history-text">{item}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      {showCreateModal && (
        <ModalCreateFeedback 
          onSubmit={createFeedback} 
          onClose={() => setShowCreateModal(false)} 
          creating={creatingFeedback} 
          feedbackData={newFeedbackData} 
          setFeedbackData={setNewFeedbackData}
          isEncrypting={isEncrypting}
        />
      )}
      {selectedFeedback && (
        <FeedbackDetailModal 
          feedback={selectedFeedback} 
          onClose={() => { 
            setSelectedFeedback(null); 
            setDecryptedSentiment(null); 
          }} 
          decryptedSentiment={decryptedSentiment} 
          setDecryptedSentiment={setDecryptedSentiment} 
          isDecrypting={isDecrypting || fheIsDecrypting} 
          decryptData={() => handleDecryptClick(selectedFeedback.id)}
          isConnected={isConnected}
          isFhevmInitialized={isInitialized && !fhevmInitializing}
        />
      )}
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="fhe-spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

const ModalCreateFeedback: React.FC<{
  onSubmit: () => void; 
  onClose: () => void; 
  creating: boolean;
  feedbackData: any;
  setFeedbackData: (data: any) => void;
  isEncrypting: boolean;
}> = ({ onSubmit, onClose, creating, feedbackData, setFeedbackData, isEncrypting }) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    if (name === 'sentiment' || name === 'rating') {
      const intValue = value.replace(/[^\d]/g, '');
      setFeedbackData({ ...feedbackData, [name]: intValue });
    } else {
      setFeedbackData({ ...feedbackData, [name]: value });
    }
  };

  return (
    <div className="modal-overlay">
      <div className="create-feedback-modal">
        <div className="modal-header">
          <h2>New Private Feedback</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        <div className="modal-body">
          <div className="fhe-notice">
            <strong>FHE 🔐 Encryption</strong>
            <p>Sentiment score encrypted with FHE (Integer 1-10 only)</p>
          </div>
          <div className="form-group">
            <label>Protocol Name *</label>
            <input 
              type="text" 
              name="name" 
              value={feedbackData.name} 
              onChange={handleChange} 
              placeholder="Enter protocol name..." 
            />
          </div>
          <div className="form-group">
            <label>Sentiment Score (1-10) *</label>
            <input 
              type="number" 
              min="1" 
              max="10" 
              name="sentiment" 
              value={feedbackData.sentiment} 
              onChange={handleChange} 
              placeholder="Enter sentiment score..." 
            />
            <div className="data-type-label">FHE Encrypted Integer</div>
          </div>
          <div className="form-group">
            <label>Public Rating (1-10) *</label>
            <input 
              type="number" 
              min="1" 
              max="10" 
              name="rating" 
              value={feedbackData.rating} 
              onChange={handleChange} 
              placeholder="Enter public rating..." 
            />
            <div className="data-type-label">Public Data</div>
          </div>
          <div className="form-group">
            <label>Feedback Description *</label>
            <textarea 
              name="description" 
              value={feedbackData.description} 
              onChange={handleChange} 
              placeholder="Enter your feedback..." 
              rows={3}
            />
          </div>
        </div>
        <div className="modal-footer">
          <button onClick={onClose} className="cancel-btn">Cancel</button>
          <button 
            onClick={onSubmit} 
            disabled={creating || isEncrypting || !feedbackData.name || !feedbackData.sentiment || !feedbackData.rating || !feedbackData.description} 
            className="submit-btn"
          >
            {creating || isEncrypting ? "Encrypting and Submitting..." : "Submit Feedback"}
          </button>
        </div>
      </div>
    </div>
  );
};

const FeedbackDetailModal: React.FC<{
  feedback: FeedbackData;
  onClose: () => void;
  decryptedSentiment: number | null;
  setDecryptedSentiment: (value: number | null) => void;
  isDecrypting: boolean;
  decryptData: () => Promise<number | null>;
  isConnected: boolean;
  isFhevmInitialized: boolean;
}> = ({ feedback, onClose, decryptedSentiment, setDecryptedSentiment, isDecrypting, decryptData, isConnected, isFhevmInitialized }) => {
  const handleDecrypt = async () => {
    if (!isConnected) return;
    if (!isFhevmInitialized) return;
    if (decryptedSentiment !== null) { 
      setDecryptedSentiment(null); 
      return; 
    }
    const decrypted = await decryptData();
    if (decrypted !== null) {
      setDecryptedSentiment(decrypted);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="feedback-detail-modal">
        <div className="modal-header">
          <h2>Feedback Details</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        <div className="modal-body">
          <div className="feedback-info">
            <div className="info-item">
              <span>Protocol Name:</span>
              <strong>{feedback.name}</strong>
            </div>
            <div className="info-item">
              <span>Creator:</span>
              <strong>{feedback.creator.substring(0, 6)}...{feedback.creator.substring(38)}</strong>
            </div>
            <div className="info-item">
              <span>Date Submitted:</span>
              <strong>{new Date(feedback.timestamp * 1000).toLocaleDateString()}</strong>
            </div>
            <div className="info-item">
              <span>Public Rating:</span>
              <strong>{feedback.rating}/10</strong>
            </div>
          </div>
          <div className="data-section">
            <h3>Private Feedback Data</h3>
            <div className="data-row">
              <div className="data-label">Sentiment Score:</div>
              <div className="data-value">
                {feedback.isVerified && feedback.decryptedValue ? 
                  `${feedback.decryptedValue} (On-chain Verified)` : 
                  decryptedSentiment !== null ? 
                  `${decryptedSentiment} (Locally Decrypted)` : 
                  "🔒 FHE Encrypted Integer"
                }
              </div>
              {!isConnected ? (
                <button 
                  className="decrypt-btn disabled"
                  title="Connect wallet to decrypt"
                >
                  🔐 Connect to Decrypt
                </button>
              ) : !isFhevmInitialized ? (
                <button 
                  className="decrypt-btn disabled"
                  title="FHEVM initializing..."
                >
                  ⏳ Initializing...
                </button>
              ) : (
                <button 
                  className={`decrypt-btn ${(feedback.isVerified || decryptedSentiment !== null) ? 'decrypted' : ''}`}
                  onClick={handleDecrypt} 
                  disabled={isDecrypting}
                >
                  {isDecrypting ? (
                    "🔓 Verifying..."
                  ) : feedback.isVerified ? (
                    "✅ Verified"
                  ) : decryptedSentiment !== null ? (
                    "🔄 Re-verify"
                  ) : (
                    "🔓 Verify Decryption"
                  )}
                </button>
              )}
            </div>
            <div className="feedback-description">
              <h4>Feedback Description:</h4>
              <p>{feedback.description}</p>
            </div>
            <div className="fhe-info">
              <div className="fhe-icon">🔐</div>
              <div>
                <strong>FHE Privacy Protection</strong>
                <p>Sentiment score encrypted with FHE. Click "Verify Decryption" to perform decryption and on-chain verification.</p>
                {!isConnected && (
                  <p className="fhe-warning">⚠️ Wallet connection required for decryption</p>
                )}
                {isConnected && !isFhevmInitialized && (
                  <p className="fhe-warning">⚠️ FHEVM initialization in progress...</p>
                )}
              </div>
            </div>
          </div>
        </div>
        <div className="modal-footer">
          <button onClick={onClose} className="close-btn">Close</button>
          {!feedback.isVerified && isConnected && isFhevmInitialized && (
            <button 
              onClick={handleDecrypt} 
              disabled={isDecrypting}
              className="verify-btn"
            >
              {isDecrypting ? "Verifying on-chain..." : "Verify on-chain"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default App;