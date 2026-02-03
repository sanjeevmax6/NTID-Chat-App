import React, { createRef, useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faAlignCenter,
  faArrowUp,
  faMicrophone,
  faPaperPlane,
  faMicrophoneSlash,
} from '@fortawesome/free-solid-svg-icons';
import styled from 'styled-components';
import { propTypes } from 'react-bootstrap/esm/Image';

/**
 * Component for the chat text box.
 * @param {*} params Params object containing the callbacks and settings for this component.
 * @returns HTML for the text box.
 */
const TextChat = ({ onSend, fontSize, enableSpeech, onSpeech, externalInput, isListening, socket }) => {
  let [message, setMessage] = useState('');
  let [messageId, setMessageId] = useState('');
  let [hasSpoken, setHasSpoken] = useState(false);
  let [messageStartTime, setMessageStartTime] = useState('');
  let inputRef = createRef();
  const timeoutRef = useRef(null);

  /**
   * Called in synchronous mode, when the text is entered into the input from the ASR transcriptions.
   */
  useEffect(() => {
    if (!!externalInput) {
      setHasSpoken(true);
      const message = externalInput.results[0].alternatives.map((alt) => alt.transcript).join(' ');
      setMessageId(externalInput.id);
      inputRef.current.value = message;
      setMessage(message);
    }
  }, [externalInput]);

  /**
   * Calls the send message callback, and resets the text in the box.
   */
  function handleSendClick() {
    if (onSend) {
      onSend(message, hasSpoken, messageId, messageStartTime);
    }
    setMessage('');
    setMessageId(null);
    setHasSpoken(false);
    inputRef.current.value = '';
  }

  /**
   * Sets the message value on typing.
   * @param {*} e The event from the text box.
   */
  function onTyping(e) {
    if (message == '') {
      setMessageStartTime(Date.now());
    }
    setMessage(e.target.value);

    socket.emit('typing');

    // Clear previous timeout
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    // After 1s of inactivity, emit stopTyping
    timeoutRef.current = setTimeout(() => {
      socket.emit('stopTyping');
    }, 1000);
  }

  /**
   * Text box keyup event callback.
   * @param {*} e The event from the text box.
   */
  function onKeyUp(e) {
    if (e.key === 'Enter') {
      handleSendClick();
    }
  }

  /**
   * Callback for the microphone icon click.
   */
  function handleSpeechClick() {
    onSpeech();
  }

  return (
    <>
      <input
        ref={inputRef}
        type="text"
        onKeyUp={onKeyUp}
        onChange={onTyping}
        className="w-75"
        placeholder="Start typing...."
        style={{
          height: '35px',
          overflow: 'scroll',
          resize: 'none',
          borderRadius: '3px',
          fontSize: fontSize,
          padding: '7.5px',
        }}
      ></input>
      <span className="chat-fa-text-chat-icon" onClick={handleSendClick}>
        <FontAwesomeIcon icon={faArrowUp} size="lg" />
        {/* <span className="lead" style={{padding: "0.5 em"}}>Send</span> */}
      </span>
      {/*
        {enableSpeech &&
        <span className={isListening ? "chat-fa-text-mic-icon-enabled" : "chat-fa-text-mic-icon" } onClick={handleSpeechClick} >
          <FontAwesomeIcon icon={faMicrophone} size="lg" />
        </span>}
      */}
      {enableSpeech && (
        <span
          className={isListening ? 'chat-fa-text-mic-icon-enabled' : 'chat-fa-text-mic-icon'}
          onClick={handleSpeechClick}
        >
          <FontAwesomeIcon icon={isListening ? faMicrophone : faMicrophoneSlash} size="lg" />
        </span>
      )}
    </>
  );
};

export default TextChat;
