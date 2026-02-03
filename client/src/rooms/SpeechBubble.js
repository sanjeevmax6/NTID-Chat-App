import React, { createRef, useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEdit, faPaperPlane } from '@fortawesome/free-solid-svg-icons';
import AppConstants from '../AppConstants';
import StringDistanceCalculator from '../util/StringDistanceCalculator';

/**
 * Component for a single speech bubble. Handles displaying the bubbles to the left or right of the screen if configured.
 * @param {*} params An object containing options and callbacks for this component.
 * @returns HTML for a speech bubble.
 */
const SpeechBubble = ({
  identifySpeakers,
  caption,
  senderUserId,
  index,
  handleSendClick,
  messageId,
  messageEditType,
}) => {
  const [isEdit, setIsEdit] = useState(false);
  const [message, setMessage] = useState('');
  const [containsLink, setContainsLink] = useState();
  const textAreaRef = createRef();
  const processedASR = renderSplitText();
  const [editStart, setEditStart] = useState();

  /**
   * Hook called when the edit button on a speech bubble is clicked.
   */
  useEffect(() => {
    if (isEdit && textAreaRef.current) {
      setEditStart(Date.now());
      textAreaRef.current.focus();
      textAreaRef.current.setSelectionRange(
        textAreaRef.current.value.length,
        textAreaRef.current.value.length
      );
    }
  }, [isEdit]);

  /**
   * Callback for sending a message from inside the speech bubble.
   */
  function onSendClick() {
    setIsEdit(false);
    handleSendClick(message, messageId, Date.now() - editStart);
  }

  /**
   * Callback to be used when text is edited in the speech bubble.
   * @param {*} e The event from the text box in the speech bubble.
   */
  function onTyping(e) {
    setMessage(e.target.value);
  }

  /**
   * Callback to be used when a key is pressed in the speech bubble.
   * @param {*} e The event from the text box in the speech bubble.
   */
  function onKeyUp(e) {
    if (e.key === 'Enter') {
      onSendClick();
    }
  }

  /**
   * Renders text in the speech bubble with the edited words stylized (strikethrough and different color).
   * @param {*} diff The text diff metadata.
   * @param {*} original The original text.
   * @param {*} edited The edited text.
   * @returns HTML for the stylized text.
   */
  function renderDiff(diff, original, edited) {
    switch (diff.type) {
      case StringDistanceCalculator.editTypes.substitution:
        return (
          <>
            {' '}
            <span className="deleted-word">{original[diff.i - 1]} </span>
            <span className="substituted-word">{edited[diff.j - 1]} </span>{' '}
          </>
        );
      case StringDistanceCalculator.editTypes.deletion:
        return <span className="deleted-word">{original[diff.i - 1]} </span>;
      default:
        return <span>{edited[diff.j - 1]} </span>;
    }
  }
  function processWord(word) {
    const regex = new RegExp(
      /(https?:\/\/)?[\w\-~]+(\.[\w\-~]+)+(\/[\w\-~@:%]*)*(#[\w\-]*)?(\?[^\s]*)?/gi
    );
    let result = regex.exec(word);
    if (result) {
      if (!containsLink) {
        setContainsLink(true);
      }
      return (
        <a href={result[0]} target="_blank" rel="noopener noreferrer">
          {word}{' '}
        </a>
      );
    } else {
      return <span>{word} </span>;
    }
  }

  /**
   * Renders text in the speech bubble split on each word, allowing styles to be applied to individual words if needed.
   * @returns HTML for the caption text.
   */
  function renderSplitText() {
    const text = caption['message'];

    if (text === '__typing__') {
      const isYou = caption.userId === senderUserId;
      const speaker = caption.speakerIndex ? `Speaker ${caption.speakerIndex}` : 'Someone';
        return (
          <span className="typing-bubble-text">
            {isYou ? 'You are typing' : `${speaker} is typing`}
            <span className="typing-dot">.</span>
            <span className="typing-dot">.</span>
            <span className="typing-dot">.</span>
          </span>
        );
    }

    if (caption['parentMessage']) {
      const original = caption['parentMessage']
        .split(' ')
        .filter((str) => !!str && str !== ' ')
        .map((str) => str.trim().replace('\n', ''));
      const edited = text
        .split(' ')
        .filter((str) => !!str && str !== ' ')
        .map((str) => str.trim().replace('\n', ''));
      let { levenPath } = StringDistanceCalculator.computeDistance(original, edited);
      return (
        <span style={{ overflowWrap: 'break-word' }}>
          {identifySpeakers && caption['speakerDisplayName'] + ' (edited): '}
          {levenPath.slice(1).map((diff) => renderDiff(diff, original, edited))}
        </span>
      );
    } else {
      if (text && text.length > 0) {
        return (
          <span style={{ overflowWrap: 'break-word' }}>
            {identifySpeakers && caption['speakerDisplayName'] + ': '}
            {text.split(' ').map((word) => processWord(word))}
          </span>
        );
      } else {
        return <></>;
      }
    }
  }

  function getBubbleClassName() {
    const isTyping = caption.message === '__typing__';
    if (isTyping) {
      if (identifySpeakers && caption['userId'] === senderUserId) {
        return 'sender-caption-container position-relative scrolling-caption-container typing-bubble';
      }
      return 'scrolling-caption-container typing-bubble';
    }

    let className = 'scrolling-caption-container ';
    if (identifySpeakers && caption['userId'] === senderUserId) {
      className += 'sender-caption-container position-relative ';
    }
    if (caption['speakerDisplayName'] == 'Speaker 1') {
      className += 'first';
    }
    if (caption['speakerDisplayName'] == 'Speaker 2') {
      className += 'second';
    }
    if (caption['speakerDisplayName'] == 'Speaker 3') {
      className += 'third';
    }
    if (caption['speakerDisplayName'] == 'Speaker 4') {
      className += 'fourth';
    }
    if (caption['message'] === '__typing__') {
      className += ' typing-bubble';
    }
    if (containsLink) {
      className += 'link-caption-container ';
    }
    return className;
  }

  return (
    <div
      className="w-100"
      style={{
        overflow: 'auto',
        float: identifySpeakers && caption['userId'] === senderUserId ? 'right' : 'left',
      }}
    >
      <div style={{ maxWidth: '400px', display: 'block' }} className={getBubbleClassName()}>
        {messageEditType !== AppConstants.messageEditTye.disabled &&
        caption['userId'] === senderUserId ? (
          <FontAwesomeIcon
            title="Edit"
            onClick={() => setIsEdit(!isEdit)}
            className="float-end p-1 chat-fa-icon"
            icon={faEdit}
            size="sm"
          />
        ) : (
          <></>
        )}
        {isEdit ? (
          <>
            <p style={{ opacity: '0%' }} className="w-75">
              {caption['message']}{' '}
            </p>
            <FontAwesomeIcon
              title="Send"
              className="float-end p-1 chat-fa-icon"
              onClick={onSendClick}
              icon={faPaperPlane}
              size="lg"
            />
            <textarea
              ref={textAreaRef}
              onKeyUp={onKeyUp}
              onChange={onTyping}
              className="position-absolute top-0 h-75"
              type="text"
              defaultValue={caption['message']}
            ></textarea>
          </>
        ) : (
          <p style={{ opacity: '100%' }}>{processedASR} </p>
        )}
      </div>
    </div>
  );
};

export default SpeechBubble;
