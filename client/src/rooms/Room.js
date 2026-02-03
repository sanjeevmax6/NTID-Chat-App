import React, { useEffect, useRef, useState } from 'react';
import { useHistory } from 'react-router';
import io from 'socket.io-client';
import Peer from 'simple-peer';
import styled from 'styled-components';
import '../util/room.css';
import {
  faClosedCaptioning,
  faCommentAlt,
  faEllipsisV,
  faMicrophoneAlt ,
  faTextHeight,
  faVideoSlash,
  faVideo,
  faMicrophoneAltSlash,
  faCog,
} from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Button, Col, Container, Dropdown, Form, Navbar, Row } from 'react-bootstrap';
import TextChat from './TextChat';
import ScrollingCaption from './ScrollingCaption';
import ErrorModal from '../util/ErrorModal';
import { NotificationContainer, NotificationManager } from 'react-notifications';
import { toast } from 'react-toastify';
import AppConstants from '../AppConstants';
import AppUtil from '../util/AppUtil';
import myImage from '../man_speaking.jpeg';
import VideoContainer from './VideoContainer';
import ConfigModal from './ConfigModal';
/**
 * Placeholder component for the HTML video tag, with additional styles.
 */
const StyledVideo = styled.video`
  display: inline-block;
  border-radius: 5px;
  border-style: solid;
  margin: 5px;
  margin-top: 10px;
  height: 220px;
  width: 420px;
`;

const Caption = styled.p`
  background-color: #2a2a2e;
  color: white;
  padding: 0.2em;
  margin-bottom: auto;
  border-radius: 3px;
`;

/**
 * Component for a single video element.
 * @param params An object containing the peer from which to show the video, and the callback for notifications.
 * @returns An instance of the component for one video feed.
 */
const Video = ({ peer, onActionSelect, show }) => {
  const ref = useRef();

  useEffect(() => {
    peer.on('stream', (stream) => {
      ref.current.srcObject = stream;
    });
  }, []);

  return (
    <div
      style={{
        display: show ? 'inline' : 'none',
        position: 'relative',
        height: '220px',
        width: '420px',
      }}
    >
      <StyledVideo
        playsInline
        autoPlay
        ref={ref}
        id={peer.config.peerId}
        onClick={handleVideoClick}
      />
      <Dropdown
        style={{ position: 'absolute', bottom: '180px', left: '10px' }}
        onSelect={(eventKey, event) => onActionSelect(eventKey)}
      >
        <Dropdown.Toggle variant="outline-primary" size="sm">
          Options
        </Dropdown.Toggle>
        <Dropdown.Menu>
          <Dropdown.Item eventKey={AppConstants.videoNotificationOptions.speakUp}>
            Speak Up
          </Dropdown.Item>
          <Dropdown.Item eventKey={AppConstants.videoNotificationOptions.slowDown}>
            Slow Down
          </Dropdown.Item>
          <Dropdown.Item eventKey={AppConstants.videoNotificationOptions.speakClearer}>
            Speak Clearer
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown>
    </div>
  );
};

function handleVideoClick(e) {
  console.log(e.target.id);
}

/**
 * Component for a single audio element.
 * @param props An object containing the peer from which to show the audio.
 * @returns An instance of the component for one audio feed.
 */
const Audio = (props) => {
  const ref = useRef();

  useEffect(() => {
    props.peer.on('stream', (stream) => {
      ref.current.srcObject = stream;
    });
  }, []);

  return (
    <>
      {/* <FontAwesomeIcon icon={faMicrophone} className="chat-fa-icon" size="lg" /> */}
      <audio playsInline autoPlay ref={ref}></audio>
    </>
  );
};

const videoConstraints = {
  height: window.innerHeight / 3,
  width: window.innerWidth / 3,
};

const audioConstraints = {
  channelCount: 1,
};

const allowedFontSizes = ['small', 'medium', 'large', 'x-large', 'xx-large'];

// const iceServersConfig = [
//     { urls: "stun:stun.l.google.com:19302" },
//     { "urls": "turn:numb.viagenie.ca", "username": "ak2816@rit.edu", "credential": "jyBQUMNLuSdxR8n" }
// ];

/**
 * Component for the room page for a user. This screen holds all major components for the communication and caption components.
 * @param {*} props Props for the component. Currently used for passing parameters from the previous page.
 * @returns An instance of the component for one room.
 */
const Room = (props) => {
  const [hiddenUsers, sethiddenUsers] = useState([]);
  const hiddenRef = useRef([]);
  const [isHidden, setHidden] = useState(false);
  const [fontSizeIndex, setFontSizeIndex] = useState(2);
  const [admins, setAdmins] = useState([]);
  const [peers, setPeers] = useState([]);
  const [asrResult, setAsrResult] = useState();
  const [asrResultSync, setAsrResultSync] = useState();
  const [isMuted, setMuted] = useState(false);
  const socketRef = useRef();
  const userVideo = useRef();
  const userAudio = useRef();
  const peersRef = useRef([]);
  const [roomID, roomOptions] = AppUtil.getQueryParams(props);
  const history = useHistory();
  const selectedDevices = history.location.state;
  const [showingConfigModal, setShowingConfigModal] = useState(false);
  const [peerAccuracyConfig, setPeerAccuracyConfig] = useState({});
  const [isTyping, setIsTyping] = useState({});
  // const [iceServersConfig, setIceServersConfig] = useState();
  let AudioContext = useRef();
  let context = useRef();
  let processor = useRef();
  let audioStream = useRef();
  let input = useRef();

  /**
   * Runs on component load, and contains all the major operations for initiating the conversation and establishing listeners used throughout.
   */

  useEffect(() => {
    // When user closes out of room, clear session token
    const handleTabClose = (event) => {
      localStorage.setItem('roomData', JSON.stringify({}));
    };
    window.addEventListener('beforeunload', handleTabClose);

    // Check for browser support.
    const hasGetUserMedia = !!(
      navigator.getUserMedia ||
      navigator.webkitGetUserMedia ||
      navigator.mozGetUserMedia ||
      navigator.msGetUserMedia ||
      (navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
    );

    if (!hasGetUserMedia) {
      AppUtil.createNotification(
        'This browser does not support streaming audio/video.',
        AppConstants.notificationType.error
      );
      return;
    }
    socketRef.current = io.connect('/');
    AudioContext.current = window.AudioContext || window.webkitAudioContext;
    context.current = new AudioContext.current();
    const biquadFilter = context.current.createBiquadFilter();
    biquadFilter.type = 'bandpass';
    biquadFilter.frequency.value = 1750;
    biquadFilter.Q.value = 0.1;

    try {
      processor.current = context.current.createScriptProcessor(2048, 1, 1);
    } catch {
      AppUtil.createNotification(
        'An error occurred while attempting to access your microphone/camera. Please rejoin this room or contact administrator.',
        AppConstants.notificationType.error
      );
      return false;
    }

    const selectedVideoConstraints = !!selectedDevices.selectedVideoDevice
      ? { ...videoConstraints, deviceId: selectedDevices.selectedVideoDevice }
      : videoConstraints;
    const selectedAudioConstraints = !!selectedDevices.selectedAudioDevice
      ? { ...audioConstraints, deviceId: selectedDevices.selectedAudioDevice }
      : audioConstraints;
    // Obtain permissions for the microphone and camera. Use the devices selected on the configure page, if any. Use the default ones otherwise.
    navigator.mediaDevices
      .getUserMedia({
        video: roomOptions.video ? selectedVideoConstraints : false,
        audio: selectedAudioConstraints,
      })
      .then((stream) => {
        audioStream.current = new MediaStream(stream.getAudioTracks());
        input.current = context.current.createMediaStreamSource(audioStream.current);
        input.current.connect(biquadFilter);
        input.current.connect(processor.current);
        processor.current.connect(context.current.destination);
        const mic = input.current.mediaStream.getAudioTracks()[0];
        // Called when the browser detects audio.
        // TODO: Chrome issues a warning for this function as it will be deprecated soon. We need to find a library/alternate mechanism for doing this.
        processor.current.onaudioprocess = function (e) {
          if (
            ((!roomOptions.isAsync && !isMuted) || roomOptions.isAsync) &&
            roomOptions.generateCaptions
          ) {
            microphoneProcess(e);
          }
        };

        if (roomOptions.video) {
          userVideo.current.srcObject = stream;

          // check if this can be used for echo cancellation
          // userVideo.current.volume = 0;
        } else {
          userAudio.current.srcObject = stream;
        }

        // 06/01/2022: Switched to Twilio servers. They require us to authenticate credentials every time, so we can't hardcode any servers.
        // We want to do these operations only after setting the ICE servers
        getIceServers((iceServersConfig) => {
          // Step 1: Tell the server that a participant has joined.
          socketRef.current.emit('join room', {
            roomID: roomID,
            isAsync: roomOptions.isAsync,
            isAdmin: roomOptions.admin,
            speakerType: roomOptions.speakerType,
            accuracyModifier: roomOptions.accuracyModifier,
            accuracyPrecision: roomOptions.accuracyPrecision,
            targetWER: roomOptions.targetWER,
          });

          // Step 2: Obtain information of other users in that room, and connect the audio/video stream to them both ways.
          socketRef.current.on('all users', (users, admins, hidden) => {
            const peers = [];
            sethiddenUsers(hidden);
            users.forEach((userID) => {
              console.log('Adding User with ID');
              console.log(userID);
              const isAdmin = admins.includes(userID) ? true : false;
              const peer = createPeer(
                userID,
                socketRef.current.id,
                stream,
                iceServersConfig,
                isAdmin
              );
              peersRef.current.push({
                peerID: userID,
                peer,
              });
              peers.push(peer);
            });
            setPeers(peers);
          });

          // Step 3: Create a listener for when a new user joins this room - we essentially need to connect the audio/video stream to them.
          socketRef.current.on('user joined', (payload) => {
            const peer = addPeer(
              payload.signal,
              payload.callerID,
              stream,
              iceServersConfig,
              payload.isAdmin
            );
            peersRef.current.push({
              peerID: payload.callerID,
              peer,
            });

            console.log('Adding User with ID');
            console.log(payload.callerID);
            setPeers((users) => [...users, peer]);
          });
        });

        // Step 4. On confirmation that a new user has been connected, transmit the audio/video.
        socketRef.current.on('receiving returned signal', (payload) => {
          const item = peersRef.current.find((p) => p.peerID === payload.id);
          item.peer.signal(payload.signal);
        });

        // When captions are received from the server, display them as per the user's config.
        socketRef.current.on('speechData', (payload) => {
          if (payload) {
            updateCaptions(payload);
            // var r = {"results":[{"alternatives":[{"words":[],"transcript":"hello","confidence":0}],"isFinal":false,"stability":0.009999999776482582,"resultEndTime":{"seconds":"3","nanos":200000000},"channelTag":0,"languageCode":""}],"error":null,"speechEventType":"SPEECH_EVENT_UNSPECIFIED"}
          }
        });

        // If the application is in synchronous mode, display the captions in the text box.
        socketRef.current.on('speechDataSync', (payload) => {
          if (payload) {
            updateCaptionsSync(payload);
          }
        });

        // When the server issues a notification, show the corresponding toast notification.
        socketRef.current.on('notification', (payload) => {
          if (payload) {
            AppUtil.createNotification(payload.message, payload.type);
          } else {
            AppUtil.createNotification('An error has occurred. Please contact administrator.');
          }
        });

        // User has clicked the microphone button, and the ASR engine has started.
        socketRef.current.on('syncSpeechStarted', (payload) => {
          // isMuted = false;
          setMuted(false);
          setAsrResultSync('');
        });

        // The ASR engine has marked the sentence as complete, and has stopped listening.
        // TODO: We may need to change/restart here if extended listening is required.
        socketRef.current.on('syncSpeechEnded', (payload) => {
          setMuted(true);
          // isMuted = true;
          setMuted(true);

          AppUtil.createNotification(
            'The sentence is marked complete by the ASR engine. Please click the mic icon to type another message.',
            AppConstants.notificationType.info
          );
          setAsrResultSync('');
        });

        // A peer has disconnected, remove them from the list of peers
        socketRef.current.on('peerDisconnected', (payload) => {
          let peerId = payload.peerId;
          console.log('Disconnecting ' + peerId);
          let targetPeer = peersRef.current.find((peer) => peer.peerID == peerId).peer;
          if (targetPeer) {
            peersRef.current = peersRef.current.filter((peer) => peer.peerID != peerId);
            setPeers((users) => {
              let filteredUsers = users.filter((user) => user != targetPeer);
              return filteredUsers;
            });
          }
        });

        socketRef.current.on('user hidden', (payload) => {
          let peerId = payload.peerId;
          hiddenRef.current.push(peerId);
          console.log('hidden');
          sethiddenUsers((users) => [...users, peerId]);
        });

        socketRef.current.on('user shown', (payload) => {
          let peerId = payload.peerId;
          let targetPeer = peersRef.current.find((peer) => peer.peerID == peerId);
          if (targetPeer) {
            let newHiddenUsers = hiddenUsers.filter((user) => user != peerId);
            sethiddenUsers(newHiddenUsers);
            hiddenRef.current = hiddenRef.current.filter((peer) => peer != peerId);
          } else {
            console.log('user not found');
          }
        });

        socketRef.current.on('user muted', (payload) => {
          let peerId = payload.peerId;
          console.log('Muting ' + peerId);
          console.log('Peersref');
          const testAudio = peersRef.current[0].peer.streams[0].getAudioTracks([0]);
          peersRef.current[0].peer.streams[0].removeTrack(testAudio);
        });
      })
      .catch((error) => {
        AppUtil.createNotification(
          'An error occurred while attempting to access your microphone/camera. Please rejoin this room or contact administrator.',
          AppConstants.notificationType.error
        );
      });

    socketRef.current.on('userTyping', (data) => {
    const isMe = data.userId === socketRef.current.id;

      setIsTyping({
        userId: data.userId,
        speakerIndex: data.speakerIndex,
        isMe: isMe
      });
    });

    socketRef.current.on('userStoppedTyping', (data) => {
      setIsTyping((prev) => {
        if (prev && prev.userId === data.userId) {
          return null;
        }
        return prev;
        });
      });
    }, []);

  function showConfigModal() {
    setShowingConfigModal(true);
  }

  function hideConfigModal() {
    setShowingConfigModal(false);
  }

  function changePeerAccuracy(e) {
    let name = e.target.name.split(' ');
    let newValue = e.target.value;
    let peerID = name[0];
    let parameter = name[1];
    if (!(peerID in peerAccuracyConfig)) {
      console.log('A');
      peerAccuracyConfig[peerID] = { accuracyModifier: null, accuracyPrecision: null };
    }
    peerAccuracyConfig[peerID][parameter] = newValue;
  }

  function handleConfigSubmit() {
    socketRef.current.emit('configSubmit', peerAccuracyConfig);
    setShowingConfigModal(false);
  }

  function change() {
    setFontSizeIndex((current) => (current === allowedFontSizes.length - 1 ? 0 : current + 1));
  }

  /**
   * Updates the captions in the text box for synchronous mode.
   * @param {*} payload The captions to display
   */
  function updateCaptionsSync(payload) {
    console.debug('Payload received');
    console.debug('Set ASR Result: ' + JSON.stringify(payload));
    setAsrResultSync(payload);
  }

  /**
   * Gets the ICE server config after authentication from the server.
   * @param {*} emitCallback The function to call when the server config is successfully received.
   */
  function getIceServers(emitCallback) {
    fetch('/api/credentials', {
      method: 'GET',
    })
      .then((response) => {
        response
          .json()
          .then((data) => {
            emitCallback(data.iceServers);
          })
          .catch((error) => {
            console.error(error);
            AppUtil.createNotification(
              'An error occurred while connecting to the relay servers. Please contact administrator.',
              AppConstants.notificationType.error
            );
          });
      })
      .catch((error) => {
        console.error(error);
        AppUtil.createNotification(
          'An error occurred while connecting to the relay servers. Please contact administrator.',
          AppConstants.notificationType.error
        );
      });
  }

  /**
   * Updates captions in asynchronous (continuous) mode.
   * @param {*} payload The captions to display.
   */
  function updateCaptions(payload) {
    console.debug('Payload received');
    console.debug('Set ASR Result: ' + JSON.stringify(payload));
    setAsrResult(payload);

    // TODO: choose item with max alt.confidence here. (0.0 indicates confidence was not set)
    // if (roomOptions.video) {
    //     var newTranscript = payload.results[0].alternatives.map(alt => alt.transcript).join(" ");
    //     // var captionsUpdated = (captions.length > 100) ? newTranscript : captions + newTranscript; // newTranscript;
    //     var captionsUpdated = "Speaker " + payload.speakerIndex + ": " + newTranscript;
    //     console.log(payload);
    //     // setCaptions(captionsUpdated);
    //     setAsrResult(payload);
    // } else {
    //     console.log('Set ASR Result: ' + JSON.stringify(payload));
    //     setAsrResult(payload);
    // }
  }

  /**
   * Helper function for converting audio buffer format for processing.
   * @param {*} buffer Float 32 buffer.
   * @returns Int 16 version of the buffer.
   */
  function convertFloat32ToInt16(buffer) {
    // let l = buffer.length;
    // let buf = new Int16Array(l / 3);

    // while (l--) {
    //   if (l % 3 === 0) {
    //     buf[l / 3] = buffer[l] * 0xffff;
    //   }
    // }
    // return buf.buffer;

    // Changing calculation to an stream rather than array buffer as SNR noise injection requires raw data
    const D = 3; // 48k -> 16k decimation; matches /3 from legacy code
    const outLen = Math.floor(buffer.length / D);
    const out = new Int16Array(outLen);
    for (let i = 0, j = 0; j < outLen; i += D, j++) {
      let s = buffer[i];
      if (s > 1) s = 1;
      else if (s < -1) s = -1;
      out[j] = s < 0 ? (s * 0x8000) : (s * 0x7FFF); // −32768..32767
    }
    return out;
  }

  /**
   * Sends the formatted (single channel, 16 bit) audio data to the server.
   * @param {*} e The audio data.
   */
  function microphoneProcess(e) {
    // console.log('Room - microphone process');
    const left = e.inputBuffer.getChannelData(0);
    const left16 = convertFloat32ToInt16(left);
    socketRef.current.emit('binaryAudioData', left16);
  }

  /**
   * Creates a peer for the current user to connect to another user in the room.
   * @param {String} userToSignal The socket id of a peer in the room.
   * @param {String} callerID The socket id of the current user.
   * @param {*} stream Current user's audio/video.
   * @param {*} iceServersConfig ICE servers to use for the connection.
   * @returns The peer object for the other user.
   */
  function createPeer(userToSignal, callerID, stream, iceServersConfig, isAdmin) {
    console.debug('Creating peer with ICE servers:');
    console.debug(iceServersConfig);

    const peer = new Peer({
      initiator: true,
      trickle: false,
      config: {
        iceServers: iceServersConfig,
        iceTransportPolicy: 'relay',
        isAdmin: isAdmin,
        peerId: userToSignal,
      },
      stream,
    });

    peer.on('signal', (signal) => {
      socketRef.current.emit('sending signal', { userToSignal, callerID, signal, isAdmin });
    });

    return peer;
  }

  /**
   * Creates a peer when a new user joins this room.
   * @param {String} incomingSignal Audio/video from the new user.
   * @param {String} callerID The socket id of the new user.
   * @param {*} stream Current user's audio/video.
   * @param {*} iceServersConfig ICE servers to use for the connection.
   * @returns The peer object for the new user.
   */
  function addPeer(incomingSignal, callerID, stream, iceServersConfig, isAdmin) {
    const peer = new Peer({
      initiator: false,
      trickle: false,
      config: {
        iceServers: iceServersConfig,
        iceTransportPolicy: 'relay',
        isAdmin: isAdmin,
        peerId: callerID,
      },
      stream,
    });

    peer.on('signal', (signal) => {
      socketRef.current.emit('returning signal', { signal, callerID });
    });

    peer.signal(incomingSignal);
    return peer;
  }

  /**
   * Called when the microphone icon is clicked.
   */
  function onSyncSpeech() {
    socketRef.current.emit('syncSpeech');
  }

  /**
   * Renders the bottom bar with options as per user's config.
   * @returns HTML for the bottom bar.
   */
  function renderOptions() {
    return (
      <Navbar style={{ borderStyle: 'groove' }} bg="light" fixed="bottom">
        <Container fluid>
          <div className="d-flex flex-wrap align-items-center justify-content-center w-100">
            {(roomOptions.video || roomOptions.admin) && (
              <div className="chat-box-wrapper me-2 d-flex align-items-center justify-content-center gap-1">
                <TextChat
                  onSend={sendTypedMessage}
                  fontSize={allowedFontSizes[fontSizeIndex]}
                  enableSpeech={!roomOptions.isAsync}
                  onSpeech={onSyncSpeech}
                  externalInput={asrResultSync}
                  isListening={!isMuted}
                  socket={socketRef.current}
                />
                <span className="chat-fa-text-chat-icon" onClick={change}>
                  <FontAwesomeIcon icon={faTextHeight} size="lg" />
                </span>
              </div>
            )}

            <div className="d-flex align-items-center justify-content-center gap-3 flex-wrap">
              {roomOptions.video && (
                <FontAwesomeIcon
                  onClick={isHidden ? showUser : hideUser}
                  icon={isHidden ? faVideoSlash : faVideo}
                  size="2x"
                  className={isHidden ? 'video-off-button' : 'video-on-button'}
                  color={isHidden && "red"}
                />
              )}

              {roomOptions.admin && (
                <FontAwesomeIcon
                  onClick={toggleSpeech}
                  icon={isMuted ? faMicrophoneAltSlash : faMicrophoneAlt}
                  size="2x"
                  className={isMuted ? 'unmute-button' : 'mute-button'}
                  color={isMuted && "red"}
                />
              )}

              {roomOptions.admin && (
                <span>
                <FontAwesomeIcon
                  icon={faCog}
                  size="2x"
                  onClick={showConfigModal}
                />
                <ConfigModal
                  showModal={showingConfigModal}
                  submit={handleConfigSubmit}
                  peers={peersRef.current}
                  changePeerAccuracy={changePeerAccuracy}
                  closeButton={hideConfigModal}
                >
                </ConfigModal>
                </span>
              )}

              <Button variant="danger" onClick={disconnectUser}>
                Leave
              </Button>
            </div>
          </div>
        </Container>
      </Navbar>
    );
  }

  /**
   * Mechanism to send notifications to an individual user.
   * @param {*} eventKey The type of notification to send.
   * @param {*} peerIndex The index of the user to notify.
   */
  function notifyUser(eventKey, peerIndex) {
    const peerID = peersRef.current[peerIndex].peerID;
    console.log('notify user: ' + eventKey + ' - ' + peerID);
    switch (eventKey) {
      case AppConstants.videoNotificationOptions.slowDown:
        socketRef.current.emit('notifyPeer', {
          peerId: peerID,
          type: AppConstants.notificationType.warning,
          message: 'Please slow down to improve the captioning accuracy.',
        });
        break;

      case AppConstants.videoNotificationOptions.speakUp:
        socketRef.current.emit('notifyPeer', {
          peerId: peerID,
          type: AppConstants.notificationType.warning,
          message: 'Please speak up to improve the captioning accuracy.',
        });
        break;
      case AppConstants.videoNotificationOptions.speakClearer:
        socketRef.current.emit('notifyPeer', {
          peerId: peerID,
          type: AppConstants.notificationType.warning,
          message: 'Please speak more clearly to improve the captioning accuracy.',
        });
        break;
    }
  }

  /**
   * Called when the user clicks the "Leave" button
   * Disconnects the socket
   */
  function disconnectUser() {
    if (window.stream) {
      window.stream.getTracks().forEach((track) => {
        track.stop();
      });
    }

    // Close audio context if it exists
    if (context.current && context.current.state !== 'closed') {
      context.current.close();
    }

    // Clear stream references
    if (userVideo.current) userVideo.current.srcObject = null;
    if (userAudio.current) userAudio.current.srcObject = null;

    socketRef.current.disconnect();
    history.push('/ExitRoom');
    window.close();
  }
  function hideUser() {
    setHidden(true);
    socketRef.current.emit('hide user');
  
    // const videoTrack = window.stream?.getVideoTracks()[0];
  
    // // Replace the track with null for peers
    // if (videoTrack) {
    //   peersRef.current.forEach(({ peer }) => {
    //     const sender = peer._pc.getSenders().find(s => s.track && s.track.kind === 'video');
    //     if (sender) {
    //       sender.replaceTrack(null);
    //     }
    //   });
  
    //   // Stop the local track — this turns off the camera hardware
    //   videoTrack.stop();
    // }
  
    // // Remove preview stream
    // if (userVideo.current) {
    //   userVideo.current.srcObject = null;
    // }
  }
  

  function showUser() {
    setHidden(false);
    socketRef.current.emit('show user');
  
    // const selectedVideoDeviceId = selectedDevices?.selectedVideoDevice;
    // const videoConstraints = selectedVideoDeviceId
    //   ? { deviceId: { exact: selectedVideoDeviceId } }
    //   : true;
  
    // navigator.mediaDevices
    //   .getUserMedia({ video: videoConstraints })
    //   .then((stream) => {
    //     window.stream = stream;
    //     userVideo.current.srcObject = stream;
  
    //     peersRef.current.forEach(({ peer }) => {
    //       const sender = peer._pc.getSenders().find(s => s.track && s.track.kind === 'video');
    //       const newTrack = stream.getVideoTracks()[0];
    //       if (sender && newTrack) {
    //         sender.replaceTrack(newTrack);
    //       }
    //     });
    //   })
    //   .catch((err) => {
    //     console.error('Error restarting video:', err);
    //     AppUtil.createNotification(
    //       'Could not restart the video device.',
    //       AppConstants.notificationType.error
    //     );
    //   });
  }

  /**
   * Renders the video section of the room.
   * @returns HTML for the user and peers' video.
   */
  function renderVideo() {
    return (
      <div className="h-100" style={{ textAlign: 'center' }}>
        {/* User's own video */}
        <StyledVideo
          style={{ visibility: isHidden ? 'hidden' : 'visible' }}
          muted
          ref={userVideo}
          autoPlay
          playsInline
        />
        <VideoContainer
          Video={Video}
          peers={peers}
          notifyUser={notifyUser}
          hiddenUsers={hiddenUsers}
        />
      </div>
    );
  }

  /**
   * Renders the audio section of the room.
   * @returns HTML for the user and peers' audio.
   */
  function renderAudio() {
    return (
      <Col>
        <p className="text-dark text-opacity-75 float-end">
          {(peers && peers.length ? peers.length + 1 : 1) + ' user(s) in this room'}
        </p>
        {/* User's audio */}
        {/* <Audio ref={userAudio} autoPlay playsInline /> */}
        {/* <FontAwesomeIcon icon={faMicrophone} className="chat-fa-icon" size="lg" /> */}
        <audio muted playsInline autoPlay ref={userAudio}></audio>
        {/* All other audio */}
        {peers.map((peer, index) => {
          return <Audio peer={peer} key={'audio-' + index} autoPlay playsInline />;
        })}
      </Col>
    );
  }

  /**
   * In progress: Renders the admin functions to intercept with a video on demand.
   * @returns HTML for the admin operations.
   */
  function renderAdmin() {
    return (
      <Col>
        <p className="text-dark text-opacity-75 float-end">
          {(peers && peers.length ? peers.length + 1 : 1) + ' user(s) in this room'}
        </p>
        {/* Only render other users' audio */}
        {peers.map((peer, index) => {
          return <Audio peer={peer} key={'audio-' + index} autoPlay playsInline />;
        })}
      </Col>
    );
  }

  /**
   * Mechanism to send a text message as a caption to users in the current room.
   * @param {String} message The message to send.
   */
  function sendTypedMessage(message, hasSpoken, messageId, messageStartTime) {
    /**
        if(hasSpoken){
            socketRef.current.emit('addASREditedMessageToLog', JSON.stringify({
                'roomId': roomID,
                'id': messageId,
                'content': message,
            }))
        }
        else{
            socketRef.current.emit('addTypedMessageToLog', JSON.stringify({
                'roomId': roomID,
                'content': message,
                'startTime': messageStartTime,
                'endTime': Date.now()
            }))
        }
         */
    socketRef.current.emit(
      'textMessage',
      JSON.stringify({
        startTime: messageStartTime,
        endTime: Date.now(),
        message: message,
        messageId: messageId,
      })
    );
    // isMuted = true;
    setMuted(true);
  }

  /**
   * Mechanism to send a potentially modified message as a caption to users in the current room.
   * @param {*} message The message to send.
   * @param {*} parentMessageId ID of the message that was modified to create the current message.
   */
  function sendEditedMessage(message, parentMessageId, editTime) {
    socketRef.current.emit('editMessage', {
      message: message,
      parentMessageId: parentMessageId,
      editTime: editTime,
    });
  }

  /**
   * Function called  when user mutes themselves
   */
  function toggleSpeech() {
    console.log('toggling isMuted to: ' + !isMuted);
    const mic = input.current.mediaStream.getAudioTracks()[0];
    mic.enabled = isMuted;
    setMuted(!isMuted);
  }

  return (
    <>
      <Container className="h-100" style={{ overflow: 'auto' }}>
        <Row
          id="videoRow"
          className="align-items-center"
          style={{
            borderStyle: 'groove',
            height: !roomOptions.video ? '2em' : roomOptions.showCaptions ? '33%' : '50%',
            overflow: 'auto',
            whiteSpace: 'nowrap',
          }}
        >
          {roomOptions.video ? renderVideo() : renderAudio()}
        </Row>
        <Row
          hidden={roomOptions.showCaptions === false}
          className="align-items-center"
          style={{
            borderLeftStyle: 'groove',
            borderRightStyle: 'groove',
            margin: 'auto',
            maxWidth: '700px',
            height: roomOptions.video ? '50%' : '75%',
            fontSize: allowedFontSizes[fontSizeIndex],
          }}
        >
          <Col className="h-100">
            <ScrollingCaption
              onSend={sendEditedMessage}
              style={{}}
              isAdmin={roomOptions.admin}
              currentUserId={socketRef.current && socketRef.current.id}
              displayCaptions={asrResult}
              identifySpeakers={roomOptions.identifySpeakers}
              messageEditType={roomOptions.messageEditType}
              isTyping = {isTyping}
            />
          </Col>
        </Row>
        <Row
          hidden={roomOptions.showCaptions === true}
          className="align-items-center"
          style={{ height: roomOptions.video ? '50%' : '75%', textAlign: 'center' }}
        >
          <Col className="h-100">
            <div className="text-dark text-opacity-50" style={{ padding: '5em' }}>
              <div>
                {' '}
                <img src={myImage} style={{ height: 200, width: 240 }} alt="Man Talking" />
              </div>
              <FontAwesomeIcon icon={faClosedCaptioning} size="3x" />
              <h5>You do not have access to view captions in this room.</h5>
            </div>
          </Col>
        </Row>
      </Container>
      {renderOptions()}
    </>
  );
};

export default Room;
