pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract FHEProtocolFeedback is ZamaEthereumConfig {
    
    struct Feedback {
        euint32 encryptedRating;        
        uint256 timestamp;              
        uint32 decryptedRating;         
        bool isVerified;                
    }
    
    struct Protocol {
        string name;                    
        string description;              
        address creator;                
        uint256 rewardPoints;            
        uint256 totalFeedbacks;          
        mapping(uint256 => Feedback) feedbacks;  
    }
    
    mapping(string => Protocol) public protocols;
    mapping(string => uint256) public protocolFeedbackCounts;
    mapping(address => uint256) public userRewardPoints;
    
    event FeedbackSubmitted(string indexed protocolId, address indexed user);
    event FeedbackDecrypted(string indexed protocolId, uint256 feedbackId, uint32 decryptedRating);
    event RewardPointsClaimed(address indexed user, uint256 points);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function submitFeedback(
        string calldata protocolId,
        externalEuint32 encryptedRating,
        bytes calldata inputProof
    ) external {
        require(bytes(protocols[protocolId].name).length > 0, "Protocol does not exist");
        
        require(FHE.isInitialized(FHE.fromExternal(encryptedRating, inputProof)), "Invalid encrypted input");
        
        uint256 feedbackId = protocolFeedbackCounts[protocolId]++;
        protocols[protocolId].feedbacks[feedbackId] = Feedback({
            encryptedRating: FHE.fromExternal(encryptedRating, inputProof),
            timestamp: block.timestamp,
            decryptedRating: 0,
            isVerified: false
        });
        
        FHE.allowThis(protocols[protocolId].feedbacks[feedbackId].encryptedRating);
        FHE.makePubliclyDecryptable(protocols[protocolId].feedbacks[feedbackId].encryptedRating);
        
        protocols[protocolId].totalFeedbacks++;
        
        emit FeedbackSubmitted(protocolId, msg.sender);
    }
    
    function verifyFeedbackDecryption(
        string calldata protocolId,
        uint256 feedbackId,
        bytes memory abiEncodedClearValue,
        bytes memory decryptionProof
    ) external {
        require(bytes(protocols[protocolId].name).length > 0, "Protocol does not exist");
        require(feedbackId < protocolFeedbackCounts[protocolId], "Invalid feedback ID");
        
        Feedback storage feedback = protocols[protocolId].feedbacks[feedbackId];
        require(!feedback.isVerified, "Feedback already verified");
        
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(feedback.encryptedRating);
        
        FHE.checkSignatures(cts, abiEncodedClearValue, decryptionProof);
        
        uint32 decodedRating = abi.decode(abiEncodedClearValue, (uint32));
        
        feedback.decryptedRating = decodedRating;
        feedback.isVerified = true;
        
        emit FeedbackDecrypted(protocolId, feedbackId, decodedRating);
    }
    
    function addProtocol(
        string calldata protocolId,
        string calldata name,
        string calldata description,
        uint256 rewardPoints
    ) external {
        require(bytes(protocols[protocolId].name).length == 0, "Protocol already exists");
        
        protocols[protocolId] = Protocol({
            name: name,
            description: description,
            creator: msg.sender,
            rewardPoints: rewardPoints,
            totalFeedbacks: 0
        });
    }
    
    function claimRewardPoints(string calldata protocolId) external {
        require(bytes(protocols[protocolId].name).length > 0, "Protocol does not exist");
        
        uint256 points = protocols[protocolId].rewardPoints;
        require(points > 0, "No reward points available");
        
        userRewardPoints[msg.sender] += points;
        protocols[protocolId].rewardPoints = 0;
        
        emit RewardPointsClaimed(msg.sender, points);
    }
    
    function getFeedback(string calldata protocolId, uint256 feedbackId) external view returns (
        euint32 encryptedRating,
        uint256 timestamp,
        bool isVerified,
        uint32 decryptedRating
    ) {
        require(bytes(protocols[protocolId].name).length > 0, "Protocol does not exist");
        require(feedbackId < protocolFeedbackCounts[protocolId], "Invalid feedback ID");
        
        Feedback storage feedback = protocols[protocolId].feedbacks[feedbackId];
        
        return (
            feedback.encryptedRating,
            feedback.timestamp,
            feedback.isVerified,
            feedback.decryptedRating
        );
    }
    
    function getProtocolInfo(string calldata protocolId) external view returns (
        string memory name,
        string memory description,
        address creator,
        uint256 rewardPoints,
        uint256 totalFeedbacks
    ) {
        require(bytes(protocols[protocolId].name).length > 0, "Protocol does not exist");
        Protocol storage protocol = protocols[protocolId];
        
        return (
            protocol.name,
            protocol.description,
            protocol.creator,
            protocol.rewardPoints,
            protocol.totalFeedbacks
        );
    }
    
    function getUserRewardPoints(address user) external view returns (uint256) {
        return userRewardPoints[user];
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}