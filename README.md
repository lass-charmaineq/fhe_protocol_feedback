# Private On-chain Customer Feedback for Protocols

The core functionality of this project is to allow users to submit encrypted feedback on DeFi or Layer 2 protocols, enabling developers to enhance products without exposing active addresses. This is achieved using **Zama's Fully Homomorphic Encryption technology**, ensuring user privacy and security.

## Understanding the Problem

In the rapidly evolving DeFi landscape, gathering user feedback is crucial for developers to adapt and improve their offerings. However, conventional feedback mechanisms often compromise user privacy, leading to a lack of honest insights and lower participation rates. Many users are hesitant to provide feedback if they fear their identities could be traced back to their on-chain activities. This creates a significant barrier to improving user-centric products.

## The FHE Solution

By employing **Zama's Fully Homomorphic Encryption (FHE)**, this project addresses the privacy concerns inherent in traditional feedback systems. FHE allows for computations on encrypted data, meaning user feedback can be analyzed without ever exposing the actual data. This is implemented using Zama's open-source libraries, such as **Concrete** and the **zama-fhe SDK**, providing developers with powerful tools to maintain confidentiality while still gathering valuable insights from their users.

## Key Features

- **Encrypted Feedback Collection:** Users can submit their feedback securely without revealing their identities or active addresses.
- **FHE Sentiment Clustering Analysis:** Leveraging FHE to analyze sentiments within the feedback while preserving privacy.
- **Privacy Rewards Distribution:** Users can earn anonymous rewards or points for providing feedback, incentivizing participation.
- **Anonymous Demand Ranking:** Understanding what users truly care about without compromising their privacy by ranking feedback based on de-identified data.

## Technology Stack

- **Zama FHE SDK:** Primary component for implementing confidential computing.
- **Node.js:** For building and running the application.
- **Hardhat/Foundry:** Development environment for smart contracts.
- **Solidity:** The programming language for writing smart contracts.

## Directory Structure

The project directory is structured as follows:
/private_onchain_customer_feedback
|-- contracts
|   |-- fhe_protocol_feedback.sol
|-- src
|   |-- index.js
|-- package.json
|-- README.md

## Installation Guide

To set up the project, ensure you have the following dependencies installed:

- **Node.js** (version 14.x or above)
- **Hardhat** or **Foundry**

1. Download and unzip the project files to your local machine. 
2. Navigate to the project directory in your terminal.
3. Execute the following command to install the necessary dependencies, including Zama FHE libraries:bash
   npm install

Please refrain from using `git clone` or any URLs to avoid installation issues.

## Build & Run Guide

To compile and run the project, follow these commands:

1. Compile the smart contracts:bash
   npx hardhat compile

2. Run the tests to ensure everything is functioning as expected:bash
   npx hardhat test

3. Start the development environment:bash
   npx hardhat run scripts/deploy.js

This will allow you to deploy the contracts and interact with the feedback system.

## Example Usage

Here’s a basic example demonstrating how to submit feedback:javascript
const { Feedback } = require('./src/index');

const encryptedFeedback = Feedback.encrypt("I love the new features!");

// Send encrypted feedback to the contract
async function submitFeedback() {
    await contract.submitFeedback(encryptedFeedback);
    console.log("Feedback submitted successfully!");
}

submitFeedback();

This simple code snippet illustrates how a user can encrypt their feedback and submit it to the smart contract without revealing their identity.

## Acknowledgements

This project is **Powered by Zama**. We extend our gratitude to the Zama team for their pioneering work and open-source tools that enable the development of confidential blockchain applications. Their innovative approach to Fully Homomorphic Encryption plays a crucial role in creating secure and privacy-preserving solutions in the blockchain ecosystem.