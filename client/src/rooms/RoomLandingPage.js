import React, { Component, useEffect, useRef, useState } from 'react';
import { useHistory } from 'react-router';
import { Button, Card, Form, ListGroup, ListGroupItem } from 'react-bootstrap';
import AppUtil from '../util/AppUtil';
import AppConstants from '../AppConstants';
import AudioVisualizer from '../util/AudioVisualizer';

/**
 * Component for the landing page for a participant to converse in.
 * @param {*} props The component props.
 * @returns HTML for the landing page.
 */
const RoomLandingPage = (props) => {
  const [videoDevices, setVideoDevices] = useState();
  const [audioInputDevices, setAudioInputDevices] = useState();
  const [isConfiguring, setIsConfiguring] = useState(false);
  const [selectedVideoDevice, setSelectedVideoDevice] = useState();
  const [selectedAudioDevice, setSelectedAudioDevice] = useState();
  const [roomID, roomOptions] = AppUtil.getQueryParams(props);
  const userVideo = useRef();
  const userAudio = useRef();
  const userAudioStream = useRef();
  const [devicesAvailable, setDevicesAvailable] = useState(false);
  const [hideVideo, setHideVideo] = useState(false);

  const history = useHistory();

  /**
   * Changes the current location to the room page.
   */
  async function beginChat() {
    const roomData = localStorage.getItem('roomData');
    if (!roomData || roomData.roomID !== props.match.params.roomID) {
      joinRoom();
      if (await inputDevicesAvailable()) {
        if (window.stream) {
          window.stream.getTracks().forEach((track) => {
            track.stop();
          });
          window.stream = null;
        }

        // Clear stream references
        if (userVideo.current) userVideo.current.srcObject = null;
        if (userAudio.current) userAudio.current.srcObject = null;
        if (userAudioStream.current) userAudioStream.current = null;

        AppUtil.createNotification('Success!', AppConstants.notificationType.success);
        history.push({
          pathname: `/room/${props.match.params.roomID}`,
          search: props.location.search,
          state: {
            selectedAudioDevice: selectedAudioDevice,
            selectedVideoDevice: selectedVideoDevice,
          },
          // state: { roomID: props.match.params.roomID }
        });
      } else {
        AppUtil.createNotification(
          'Could not access microphone/camera. Please check to ensure that no other applications are using them.',
          AppConstants.notificationType.error
        );
      }
    }
    // props.history.push(`/room/${id}`);
  }

  async function inputDevicesAvailable() {
    AppUtil.createNotification(
      'Checking microphone/camera availability...',
      AppConstants.notificationType.info
    );
    const audioConstraints = {
      channelCount: 1,
    };
    const videoConstraints = {
      height: window.innerHeight / 3,
      width: window.innerWidth / 3,
    };
    const selectedVideoConstraints = !!selectedVideoDevice
      ? { ...videoConstraints, deviceId: selectedVideoDevice }
      : videoConstraints;
    const selectedAudioConstraints = !!selectedAudioDevice
      ? { ...audioConstraints, deviceId: selectedAudioDevice }
      : audioConstraints;
    return await navigator.mediaDevices
      .getUserMedia({
        video: roomOptions.video ? selectedVideoConstraints : false,
        audio: selectedAudioConstraints,
      })
      .then((stream) => {
        return true;
      })
      .catch((error) => {
        return false;
      });
  }

  /**
   * Helper function to display a default error message on this page.
   * @param {*} error The error message to log.
   */
  function showErrorMessage(error) {
    console.error(error);
    AppUtil.createNotification(
      'An error occurred while attempting to access your microphone/camera. Please rejoin this room or contact administrator.',
      AppConstants.notificationType.error
    );
  }
  useEffect(() => {
    // Check if the user has already joined the room
    const roomData = localStorage.getItem('roomData');
    const currID = props.match.params.roomID;
    if (roomData !== null) {
      const { hasJoined, roomID } = JSON.parse(roomData);
      if (hasJoined == true && roomID == currID) {
        // If the user has already joined, redirect or show a message
        // For example, you can redirect to a different page
        window.location.href = '/alreadyJoined';
      }
    }

    if (window.stream && window.stream.getVideoTracks().length > 0) {
      // If there's at least one video track and it's enabled, video is on (not hidden)
      setHideVideo(!window.stream.getVideoTracks()[0].enabled);
    }

    return () => {
      if (window.stream) {
        window.stream.getTracks().forEach((track) => {
          track.stop();
        });
        window.stream = null;
      }

      if (userVideo.current) userVideo.current.srcObject = null;
      if (userAudio.current) userAudio.current.srcObject = null;
      if (userAudioStream.current) userAudioStream.current = null;
    };
  }, []);
  function joinRoom() {
    console.log(props.match.params.roomID);
    const roomID = props.match.params.roomID;
    const roomData = { hasJoined: true, roomID: roomID };
    // Set the flag in sessionStorage to indicate that the user has joined
    localStorage.setItem('roomData', JSON.stringify(roomData));
  }
  /**
   * Callback to use after permissions to the audio/video devices have been obtained.
   * @param {*} devices The devices that the permissions are obtained for.
   */
  function gotDevices(devices) {
    const filteredVideoDevices = devices.filter((device) => device.kind === 'videoinput');
    setVideoDevices(filteredVideoDevices);

    const filteredAudioDevices = devices.filter((device) => device.kind === 'audioinput');
    setAudioInputDevices(filteredAudioDevices);
  }

  /**
   * Shows the configuration screen.
   */
  function configureMediaDevices() {
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        gotDevices(devices);
        setIsConfiguring(true);
        changeInputs(
          audioInputDevices && audioInputDevices[0].deviceId,
          videoDevices && videoDevices[0].deviceId
        );
      })
      .catch(showErrorMessage);
  }

  /**
   * Gets the list of available video devices.
   * @returns The available video devices, as a list of HTML elements for a HTML drop down.
   */
  function getVideoDeviceOptions() {
    if (videoDevices) {
      return videoDevices.map((device, index) => (
        <option key={index} value={device.deviceId}>
          {' '}
          {!!device.label ? device.label : 'Camera ' + (index + 1)}{' '}
        </option>
      ));
    } else {
      showErrorMessage();
    }
  }

  /**
   * Gets the list of available audio devices.
   * @returns The available audio devices, as a list of HTML elements for a HTML drop down.
   */
  function getAudioDeviceOptions() {
    if (audioInputDevices) {
      return audioInputDevices.map((device, index) => (
        <option key={index} value={device.deviceId}>
          {' '}
          {!!device.label ? device.label : 'Microphone ' + (index + 1)}{' '}
        </option>
      ));
    } else {
      showErrorMessage();
    }
  }

  /**
   * Changes the audio/video device in use.
   * @param {*} audioDeviceId The ID of the selected audio device.
   * @param {*} videoDeviceId The ID of the selected video device.
   */
  function changeInputs(audioDeviceId, videoDeviceId) {
    // If only changing audio, don't touch video
    if (audioDeviceId && !videoDeviceId) {
      // Stop only existing audio tracks
      if (window.stream) {
        window.stream.getAudioTracks().forEach((track) => track.stop());
      }

      // Get only new audio
      const audioConstraints = {
        audio: { deviceId: audioDeviceId ? { exact: audioDeviceId } : undefined },
      };

      navigator.mediaDevices
        .getUserMedia(audioConstraints)
        .then((audioStream) => {
          // Add these new audio tracks to the existing stream
          const audioTracks = audioStream.getAudioTracks();

          // Remove any existing audio tracks from window.stream
          if (window.stream) {
            const existingAudioTracks = window.stream.getAudioTracks();
            existingAudioTracks.forEach((track) => window.stream.removeTrack(track));

            // Add new audio tracks to existing stream
            audioTracks.forEach((track) => window.stream.addTrack(track));
          } else {
            // If no existing stream, create one
            window.stream = audioStream;
          }

          // Update audio visualizer
          userAudioStream.current = new MediaStream(audioTracks);

          // Update state
          setSelectedAudioDevice(audioDeviceId);

          return navigator.mediaDevices.enumerateDevices();
        })
        .then((devices) => gotDevices(devices))
        .catch(showErrorMessage);
    }
    // If only changing video, don't touch audio
    else if (!audioDeviceId && videoDeviceId) {
      // Stop only existing video tracks
      if (window.stream) {
        window.stream.getVideoTracks().forEach((track) => track.stop());
      }

      // Get only new video
      const videoConstraints = {
        video: { deviceId: videoDeviceId ? { exact: videoDeviceId } : undefined },
      };

      navigator.mediaDevices
        .getUserMedia(videoConstraints)
        .then((videoStream) => {
          // Get new video tracks
          const videoTracks = videoStream.getVideoTracks();

          // Remove any existing video tracks from window.stream
          if (window.stream) {
            const existingVideoTracks = window.stream.getVideoTracks();
            existingVideoTracks.forEach((track) => window.stream.removeTrack(track));

            // Add new video tracks to existing stream
            videoTracks.forEach((track) => window.stream.addTrack(track));
          } else {
            // If no existing stream, create one
            window.stream = videoStream;
          }

          // Update video display
          if (roomOptions.video) {
            userVideo.current.srcObject = window.stream;
          }

          // Update state
          setSelectedVideoDevice(videoDeviceId);

          return navigator.mediaDevices.enumerateDevices();
        })
        .then((devices) => gotDevices(devices))
        .catch(showErrorMessage);
    }
    // If changing both, use the original approach
    else {
      // Original implementation for changing both
      if (window.stream) {
        window.stream.getTracks().forEach((track) => {
          track.stop();
        });
      }

      const audioSource = audioDeviceId || selectedAudioDevice;
      const videoSource = videoDeviceId || selectedVideoDevice;

      const constraints = {
        audio: { deviceId: audioSource ? { exact: audioSource } : undefined },
        video: roomOptions.video
          ? { deviceId: videoSource ? { exact: videoSource } : undefined }
          : false,
      };

      navigator.mediaDevices
        .getUserMedia(constraints)
        .then((stream) => {
          window.stream = stream;

          if (roomOptions.video) {
            userVideo.current.srcObject = stream;
          }

          userAudioStream.current = new MediaStream(stream.getAudioTracks());

          if (audioDeviceId) setSelectedAudioDevice(audioDeviceId);
          if (videoDeviceId) setSelectedVideoDevice(videoDeviceId);

          return navigator.mediaDevices.enumerateDevices();
        })
        .then((devices) => gotDevices(devices))
        .catch(showErrorMessage);
    }
  }

  function cancelConfigureInput() {
    if (window.stream) {
      window.stream.getTracks().forEach((track) => {
        track.stop();
      });
      window.stream = null;
    }

    if (userVideo.current) userVideo.current.srcObject = null;
    if (userAudio.current) userAudio.current.srcObject = null;
    if (userAudioStream.current) userAudioStream.current = null;

    setIsConfiguring(false);
  }

  /**
   * Generates HTML for the configuration screen.
   * @returns The HTML for the configuration screen.
   */
  function renderConfigScreen() {
    return (
      <div
        className="w-75 m-auto "
        style={{ display: 'block', overflow: 'scroll', height: '100%' }}
      >
        <Card>
          <Card.Body>
            <Card.Title>Configure inputs</Card.Title>
            <Card.Subtitle className="mb-2 text-muted">
              You may be asked to grant this application permissions to your audio/video devices.
              {/* Please allow those and select the audio/video devices that you'd like to use. */}
            </Card.Subtitle>
            <ListGroup>
              <ListGroupItem>
                <div className="float-end">
                  <Button
                    className="mx-1"
                    variant="secondary"
                    onClick={() => cancelConfigureInput()}
                  >
                    Cancel
                  </Button>
                  <Button className="mx-0" variant="success" onClick={beginChat}>
                    Begin study
                  </Button>
                </div>
              </ListGroupItem>
              {roomOptions.video && (
                <ListGroupItem>
                  <div
                    className="h-25 m-auto"
                    style={{
                      maxHeight: '250px',
                      border: '1px solid #ddd',
                      borderRadius: '4px',
                    }}
                  >
                    <video
                      className="h-100"
                      style={{ maxHeight: '250px' }}
                      ref={userVideo}
                      muted
                      playsInline
                      autoPlay
                    ></video>
                  </div>
                  <Form.Check
                    id="configure-video"
                    type="switch"
                    checked={!hideVideo}
                    onChange={() => {
                      // Toggle the camera on/off physically
                      if (!hideVideo) {
                        if (window.stream) {
                          window.stream.getVideoTracks().forEach((track) => {
                            track.stop();
                          });
                        }
                      } else {
                        changeInputs(null, selectedVideoDevice);
                      }
                      setHideVideo(!hideVideo);
                    }}
                    label="Show Video"
                  />
                  <div>
                    <Form.Label htmlFor="app-select-video">Select Video:</Form.Label>
                    <Form.Select
                      id="app-select-video"
                      onChange={(e) => changeInputs(null, e.target.value)}
                    >
                      {getVideoDeviceOptions()}
                    </Form.Select>
                  </div>
                </ListGroupItem>
              )}
              <ListGroupItem>
                <audio playsInline autoPlay ref={userAudio}></audio>
                <div style={{ height: '10%' }}>
                  <AudioVisualizer audioStream={userAudioStream.current} />
                </div>
                <div>
                  <Form.Label htmlFor="app-select-audio">Select Audio:</Form.Label>
                  <Form.Select
                    id="app-select-audio"
                    onChange={(e) => changeInputs(e.target.value, null)}
                  >
                    {getAudioDeviceOptions()}
                  </Form.Select>
                </div>
              </ListGroupItem>
            </ListGroup>
          </Card.Body>
        </Card>
        <div
          style={{
            display: 'flex',
            height: '100px',
            justifyContent: 'center',
          }}
        >
          "Please configure your microphone or camera."
        </div>
      </div>
    );
  }

  /**
   * Generates HTML for the landing page.
   * @returns The HTML for the landing page.
   */
  function renderHomeScreen() {
    return (
      <div className="text-center welcome">
        <h3>VoIP Chat Application</h3>
        <p className="lead">
          This application requires access to your microphone to proceed with the study.
        </p>
        {/* <p className="lead">Click on the 'Begin Study' button below to provide this access, and begin the study.</p> */}
        <span className="lead">Click on the </span>
        <Button variant="success" size="sm" disabled>
          Begin study
        </Button>
        <span className="lead"> button below to provide this access, and begin the study.</span>
        <br />
        <span className="lead">Click on the </span>
        <Button variant="outline-primary" size="sm" disabled>
          Configure
        </Button>
        <span className="lead"> button below to test or change your microphone.</span>
        <br />
        <br />

        <Button className="mx-2" variant="outline-primary" onClick={configureMediaDevices}>
          Configure
        </Button>
        <Button variant="success" onClick={beginChat}>
          Begin study
        </Button>
      </div>
    );
  }

  return isConfiguring ? renderConfigScreen() : renderHomeScreen();
};
export default RoomLandingPage;
