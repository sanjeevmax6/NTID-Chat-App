import React from 'react';
import { Button, Modal } from 'react-bootstrap';

/**
 * Component for a single speech bubble. Handles displaying the bubbles to the left or right of the screen if configured.
 * @param {*} params An object containing options and callbacks for this component.
 * @returns HTML for a speech bubble.
 */
const ConfigModal = ({ showModal, peers, submit, changePeerAccuracy, closeButton }) => {
  return (
    <Modal show={showModal} onHide={closeButton}>
      <Modal.Header closeButton>
        <Modal.Title>Configure User Settings</Modal.Title>
      </Modal.Header>
      <Modal.Body style={{ maxHeight: '50vh', overflowY: 'scroll' }}>
        <ul style={{ listStyleType: 'none' }}>
          {peers.map((peer) => (
            <div className="peer-settings" style={{ display: 'flex', flexDirection: 'column' }}>
              <li style={{ fontWeight: 'bold' }}>User ID: {peer.peerID}</li>
              Accuracy Modifier
              <input
                onChange={changePeerAccuracy}
                name={peer.peerID + ' ' + 'accuracyModifier'}
              ></input>
              Accuracy Precision
              <input
                onChange={changePeerAccuracy}
                name={peer.peerID + ' ' + 'accuracyPrecision'}
              ></input>
            </div>
          ))}
        </ul>
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={submit}>
          Save & Exit
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

export default ConfigModal;
