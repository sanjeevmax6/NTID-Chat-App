import React, { createRef, useEffect, useRef, useState } from 'react';
import AppConstants from '../AppConstants';
import SpeechBubble from './SpeechBubble';
import ScrollToBottom from 'react-scroll-to-bottom';

/**
 * Component for holding the speech bubbles. Handles the auto-scroll.
 * @param {*} params Params object containing the callbacks and settings for this component.
 * @returns HTML for the speech bubble container.
 */
const ScrollingCaption = ({
  currentUserId,
  displayCaptions,
  identifySpeakers,
  onSend,
  messageEditType,
  isTyping,
}) => {
  const senderUserId = currentUserId;
  // const [captions, setCaptions] = useState([{"userId": 1, "message": "This is a test message This is a test message"}, {"userId": 2, "message": "This is a test message 2 This is a test message 2 This is a test message 2 This is a test message 2 This is a test message 2"}]); // [{ string: string }]
  const [captions, setCaptions] = useState([]);
  const [inProgress, setInProgress] = useState({}); // { string: string }
  let messagesContainer = createRef();

  /**
   * Called when the captions are updated. Decides whether the caption should be updated in an existing speech bubble, or a new bubble should be created.
   */
  useEffect(() => {
    if (displayCaptions && displayCaptions.results && displayCaptions.results[0]) {
      const message = displayCaptions.results[0].alternatives
        .map((alt) => alt.transcript)
        .join(' ');
      if (displayCaptions.results[0].isFinal) {
        const captionsCopy = [...captions];

        if (
          displayCaptions.parentMessageId &&
          messageEditType === AppConstants.messageEditTye.inline
        ) {
          // changing the object by reference should be enough here.
          const originalCaption = captionsCopy.find(
            (c) => c.id === displayCaptions.parentMessageId
          );
          originalCaption.id = displayCaptions.id;
          originalCaption.parentMessage = originalCaption.message;
          originalCaption.message = message;
        } else {
          captionsCopy.push({
            id: displayCaptions.id,
            userId: displayCaptions.userId,
            message: message,
            speakerDisplayName: 'Speaker ' + displayCaptions.speakerIndex,
            parentMessage: displayCaptions.parentMessageId
              ? captionsCopy.find((c) => c.id === displayCaptions.parentMessageId)?.message
              : null,
          });
        }

        const inProgressCopy = {};
        Object.assign(inProgressCopy, inProgress);
        delete inProgressCopy[displayCaptions.userId];
        setCaptions(captionsCopy);
        setInProgress(inProgressCopy);
      } else {
        const inProgressCopy = {};
        Object.assign(inProgressCopy, inProgress);
        inProgressCopy[displayCaptions.userId] = [
          message,
          'Speaker ' + displayCaptions.speakerIndex,
        ];
        setInProgress(inProgressCopy);
      }
    }
  }, [displayCaptions]);

  function scrollToMyRef() {
    const scroll = messagesContainer.current.scrollHeight - messagesContainer.current.clientHeight;
    messagesContainer.current.scrollTo(0, scroll);
  }

  function getBubbleClassName(userID, speakerDisplayName) {
    let className = 'scrolling-caption-container ';
    console.log(userID, speakerDisplayName);
    if (identifySpeakers && userID === senderUserId) {
      className += 'sender-caption-container position-relative ';
    }
    if (speakerDisplayName == 'Speaker 1') {
      className += 'first';
    }
    if (speakerDisplayName == 'Speaker 2') {
      className += 'second';
    }
    if (speakerDisplayName == 'Speaker 3') {
      className += 'third';
    }
    if (speakerDisplayName == 'Speaker 4') {
      className += 'fourth';
    }
    return className;
  }

  /**
   * Renders the div to hold the speech bubbles.
   * @returns HTML for the conversation container.
   */
  function renderCaptionContainer() {
    const containers = [];
    for (let index = 0; index < captions.length; index++) {
      const caption = captions[index];
      if (caption && caption['message']) {
        containers.push(
          <SpeechBubble
            key={'msg-' + index}
            identifySpeakers={identifySpeakers}
            caption={caption}
            senderUserId={senderUserId}
            index={index}
            handleSendClick={onSend}
            messageId={caption['id']}
            messageEditType={messageEditType}
          />
        );
      }
    }

    if (inProgress) {
      Object.keys(inProgress).forEach((k, i) => {
        console.log(k);
        if (inProgress[k]) {
          containers.push(
            <div
              className="w-100"
              style={{ float: identifySpeakers && k === senderUserId ? 'right' : 'left' }}
            >
              <div
                className={getBubbleClassName(k, inProgress[k][1])}
                key={'msg-' + (captions.length + i)}
              >
                <p style={{ opacity: '100%' }}> {inProgress[k][0]} </p>
              </div>
            </div>
          );
        }
      });
    }
    
    if (isTyping && isTyping.userId) {
      containers.push(
        <SpeechBubble
          key="typing-bubble"
          identifySpeakers={true}
          caption={{
            ...isTyping,
            message: '__typing__',
            speakerDisplayName: 'Speaker ' + isTyping.speakerIndex,
          }}
          senderUserId={currentUserId}
          index={captions.length + 1}
          handleSendClick={() => {}}
          messageId={-1}
          messageEditType={AppConstants.messageEditTye.disabled}
        />
      );
    }


    return containers;
  }

  return (
    <div className="scrolling-caption-wrapper h-100 d-flex flex-column">
      <ScrollToBottom className="caption-container flex-grow-1">
        {renderCaptionContainer()}
      </ScrollToBottom>
    </div>
  );
};

export default ScrollingCaption;
