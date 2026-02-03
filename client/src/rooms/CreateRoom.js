import React, { useState } from 'react';
import { v1 as uuid } from 'uuid';
import '../util/room.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCopy,
  faDownload,
  faEdit,
  faPaperPlane,
  faQuestionCircle,
} from '@fortawesome/free-solid-svg-icons';
import {
  Button,
  ButtonGroup,
  Dropdown,
  Form,
  Modal,
  OverlayTrigger,
  Table,
  ToggleButton,
  Tooltip,
} from 'react-bootstrap';
import { stringify } from 'querystring';
import { CopyToClipboard } from 'react-copy-to-clipboard';
import AppUtil from '../util/AppUtil';
import AppConstants from '../AppConstants';
import Moment from 'react-moment';
import moment from 'moment';
import axios from 'axios';
import ASRToCSV from './ASRToCSV';
const FormData = require('form-data');
/**
 * Component for the main administrative page of the application, used to generate and copy shareable links.
 * @param {*} props Props for the React component.
 * @returns HTML for the administrative page.
 */
const CreateRoom = (props) => {
  const [roomId, setRoomId] = useState('');
  const routerPath = 'room_/';
  const [queryParams, setQueryParams] = useState(genQueryParams());
  const [copyBtnToolTipText, setCopyBtnToolTipText] = useState('Copy Room ID');
  //const [audioModeParticipantType, setAudioModeParticipantType] = useState("hh");
  const [showTranscripts, setShowTranscripts] = useState(false);
  const [showOptionsHelp, setShowOptionsHelp] = useState(false);
  const [showSendFileToASR, setShowSendFileToASR] = useState(false);
  const [startTime, setStartTime] = useState(false);
  const [timeDataInTranscript, setTimeDataInTranscript] = useState(false);
  const [transcripts, setTranscripts] = useState([]);
  const [selectedFile, setSelectedFile] = useState();
  const [showAccuracyPopup, setShowAccuracyPopup] = useState(false);
  const [accuracyModifier, setAccuracyModifier] = useState(null);
  const [accuracyPrecision, setAccuracyPrecision] = useState(null);
  const [targetWER, setTargetWER] = useState(null);

  /**
   * Creates a query params object, using defaults for the parameters if no value is specified.
   * @param {Boolean} video Toggles whether video is displayed to the user, and if the user's video is transmitted.
   * @param {Boolean} captions Toggles whether the user can see captions.
   * @param {Boolean} genCaptions Toggles whether captions are generated for the user.
   * @param {Boolean} idSpeaker Toggles whether the speaker names are shown in the captions to the user.
   * @param {String} edit Sets the type of message editing for the user.
   * @param {Boolean} admin Toggles whether the user is an admin.
   * @param {Boolean} async Toggles the mode of caption generation.
   * @returns The query params object.
   */
  function genQueryParams(
    video = false,
    captions = false,
    genCaptions = false,
    idSpeaker = false,
    edit = 'none',
    admin = false,
    async = true,
    speakerType = null,
    accuracyModifier = null,
    accuracyPrecision = null,
    targetWER = null,
  ) {
    return {
      video: video,
      captions: captions,
      genCaptions: genCaptions,
      idSpeaker: idSpeaker,
      edit: edit,
      admin: admin,
      async: async,
      speakerType: speakerType ? speakerType : 'unidentified',
      accuracyModifier: accuracyModifier ? accuracyModifier : null,
      accuracyPrecision: accuracyPrecision ? accuracyPrecision : null,
      targetWER: targetWER ? targetWER : null,
    };
  }

  /**
   * Generates a full URI using the query params and the current web address.
   * @param {*} params The query params to add to the URI.
   * @returns Fully qualified web URI.
   */
  function getFullUri(params) {
    return window.location.href + routerPath + createFullQueryString(params);
  }

  /**
   * Sets the hover text for the "Copy" icon.
   */
  function showCopiedOverlay() {
    setCopyBtnToolTipText('Copied!');
    setTimeout(() => {
      setCopyBtnToolTipText('Copy Room ID');
    }, 2000);
  }

  /**
   * Generates a new room id based on the type of room selected.
   * @param {*} eventKey The type of the room.
   */
  function createNewRoomId(eventKey) {
    let newRoomId = uuid();
    setRoomId(newRoomId);
    switch (eventKey) {
      case 'video':
        setQueryParams(genQueryParams(true, true, true, true, 'inline', false, true, 'custom'));
        break;
      case 'controlledRelease':
        setQueryParams(genQueryParams(true, true, true, true, 'none', false, false, 'hearing'));
        break;
      case 'autoReleaseWithoutEdit':
        setQueryParams(genQueryParams(true, true, true, true, 'none', false, true, 'hearing'));
        break;
      case 'autoReleaseWithEdit':
        setQueryParams(genQueryParams(true, true, true, true, 'inline', false, true, 'hearing'));
        break;
      case 'accuracyManipulationTest':
        setShowAccuracyPopup(true);
        break;
      default:
        setQueryParams(genQueryParams(false, true, true, false, 'none', false, true));
    }
  }

  /**
   * Toggles the captions option.
   */
  function toggleCaptions() {
    setQueryParams({ ...queryParams, captions: !queryParams.captions });
  }

  /**
   * Toggles the generate captions option.
   */
  function toggleGenCaptions() {
    setQueryParams({ ...queryParams, genCaptions: !queryParams.genCaptions });
  }

  /**
   * Toggles the speaker id option.
   */
  function toggleIdentifySpeaker() {
    setQueryParams({ ...queryParams, idSpeaker: !queryParams.idSpeaker });
  }

  /**
   * Toggles the captions mode option.
   */
  function toggleAsyncMode() {
    setQueryParams({ ...queryParams, async: !queryParams.async });
  }

  /**
   * Toggles the admin mode option
   */
  function toggleAdminMode() {
    setQueryParams({ ...queryParams, admin: !queryParams.admin });
  }

  /**
   * Sets the type of message editing.
   */
  function changeMessageEditType(type) {
    setQueryParams({ ...queryParams, edit: type });
  }

  /**
   * Generates the full query params using the room id and room options.
   */
  function createFullQueryString(params) {
    return roomId + '?' + stringify(params);
  }

  /**
   * Generate a UUID as an identifier when polling the backend server for the results of the transcription of a MP3 file
   * @returns
   */
  function generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var uuid = (Math.random() * 16) | 0,
        v = c == 'x' ? uuid : (uuid & 0x3) | 0x8;
      return uuid.toString(16);
    });
  }

  /**
   * Displays the tooltip for the "Copy" button.
   * @param {*} props Props to the tooltip component
   * @returns Callback to be used for rendering the tooltip.
   */
  const renderTooltip = (props) => (
    <Tooltip id="button-tooltip" {...props}>
      {copyBtnToolTipText}
    </Tooltip>
  );

  /**
   * Button to redirect to createRoom and copy button.
   * @param {*} params The query params to render.
   * @returns HTML for the text and button.
   */
  function renderUriBox(params, label = "Go to Room") {
    return (
      <div className="d-inline-flex">
        <CopyToClipboard text={getFullUri(params)} onCopy={showCopiedOverlay}>
          <Button variant="light" className="border-end-0 rounded-end-0">
            <FontAwesomeIcon icon={faCopy} />
          </Button>
        </CopyToClipboard>
        
        <Button 
          variant="primary"
          className="rounded-start-0"
          onClick={() => window.open(getFullUri(params), '_blank')}
        >
          {label}
        </Button>
      </div>
    );
  }

  /**
   * Downloads transcript metadata from the server.
   */
  function downloadTranscripts() {
    // Alert the user that the application is fetching the transcripts
    AppUtil.createNotification(
      'Fetching transcripts. This may take a moment.',
      AppConstants.notificationType.info
    );
    fetch('/api/transcript', {
      method: 'GET',
    })
      .then((response) => {
        response
          .json()
          .then((data) => {
            // Sort the transcripts by time, and present them to the user
            // console.log(data.sort((tr1, tr2) => new Date(tr2["timestamp"]) - new Date(tr1["timestamp"])));
            setTranscripts(
              data.sort((tr1, tr2) => new Date(tr2['timestamp']) - new Date(tr1['timestamp']))
            );
            setShowTranscripts(true);
          })
          .catch((error) => {
            console.error(error);
            // Inform the user that an error has occurred
            AppUtil.createNotification(
              'An error occurred while trying to fetch the transcripts. Please contact administrator.',
              AppConstants.notificationType.error
            );
          });
      })
      .catch((error) => {
        console.error(error);
        AppUtil.createNotification(
          'An error occurred while trying to fetch the transcripts. Please contact administrator.',
          AppConstants.notificationType.error
        );
      });
  }

  /**
   * Opens the modal for sending a file
   */
  function openSendFileModal() {
    setShowSendFileToASR(true);
  }

  /**
   * Handler for when a file is loaded, sets the selected file to the uploaded file
   */
  function handleFileSelect(event) {
    setSelectedFile(event.target.files[0]);
  }

  /**
   * Handles the input of the start time
   * @param {*} event The event passed in by the start time input
   */
  function handleStartTimeInput(event) {
    let inputTime = moment(event.target.value, 'HH:mm:ss');
    if (startTime) {
      inputTime.set('year', startTime.year());
      inputTime.set('month', startTime.month());
      inputTime.set('date', startTime.date());
    }
    setStartTime(inputTime);
  }

  /**
   * Handles the input of the start date
   * @param {*} event The event passed in by the start date input
   */
  function handleStartDateInput(event) {
    let inputDate = moment(event.target.value, 'YYYY-MM-DD');
    if (startTime) {
      inputDate.set('hour', startTime.hour());
      inputDate.set('minute', startTime.minute());
      inputDate.set('second', startTime.second());
    }
    setStartTime(inputDate);
  }

  /**
   * Handles the toggling of the time data checkbox
   */
  function handleTimeDataCheckboxToggle() {
    setTimeDataInTranscript(!timeDataInTranscript);
  }

  async function waitForRecordingASR(senderUUID) {
    // Set up the request for checking if the Recording ASR data is ready
    let form = new FormData();
    form.append('senderID', senderUUID);
    let response = undefined;
    while (!response || !response.data) {
      // If the data is still unavailable, check again in 15 seconds
      await new Promise((resolve) => setTimeout(resolve, 15000));
      response = await axios.get('/api/recording/ASR', {
        params: {
          senderID: senderUUID,
        },
      });
    }
    return response;
  }

  /**
   * Send the file to the fileToASR endpoint
   */
  function sendFileToASR() {
    //Send the user a notification that their file has been uploaded
    AppUtil.createNotification(
      'File upload successful! Results may take a while to process.',
      AppConstants.notificationType.success
    );
    //Initialize the converter for processing ASR Data recieved from google
    const ASRConverter = new ASRToCSV(startTime, timeDataInTranscript);
    let form = new FormData();
    let senderUUID = generateUUID();
    form.append('file', selectedFile);
    form.append('senderID', senderUUID);
    // Send the file to the google ASR
    axios.post('/api/recording', form);
    // Wait for the ASR response, then process it.
    waitForRecordingASR(senderUUID).then((response) =>
      ASRConverter.ParseRecordingData(response.data)
    );
  }

  /**
   * Closes the Downloads modal.
   */
  function handleModalClose() {
    setShowTranscripts(false);
  }

  /**
   * Closes the Help modal.
   */
  function handleHelpModalClose() {
    setShowOptionsHelp(false);
  }
  /**
   * Closes the Send File to ASR modal
   */
  function handleSendFileModalClose() {
    setShowSendFileToASR(false);
  }

  /**
   * Gets the HTML for the pre-configured options for audio-only mode.
   * @returns HTML for the audio-only mode options.
   */
  function renderCaptionPhoneOptions() {
    return (
      <>
        <label htmlFor="app-room-id-hh">Hard of Hearing Participant:</label>
        <div className="mt-4 d-flex flex-wrap justify-content-center gap-3">
        {renderUriBox(
          genQueryParams(true, true, false, false, 'none', false, true, 'hardOfHearing', accuracyModifier, accuracyPrecision, targetWER),
          "Hard of Hearing"
        )}
        {renderUriBox(
          genQueryParams(true, false, true, false, 'none', false, true, 'hearing', accuracyModifier, accuracyPrecision, targetWER),
          "Hearing"
        )}
        {renderUriBox(
          genQueryParams(true, true, true, true, 'inline', true, true, 'admin', accuracyModifier, accuracyPrecision, targetWER),
          "Administrator"
        )}
      </div>
      </>
    );
  }

  /**
   * Gets the HTML for the video mode, and options to change the room options.
   * @returns HTML for the video mode.
   */
  function renderVideoOptions() {
    return (
      <div>
        <div className="room-id-options">
          <Form style={{ textAlign: 'left' }}>
            <fieldset>
              <Form.Check
                id="app-display-captions"
                type="switch"
                checked={queryParams['captions']}
                onChange={toggleCaptions}
                label="Show Captions"
              />
              <Form.Check
                id="app-generate-captions"
                type="switch"
                checked={queryParams['genCaptions']}
                onChange={toggleGenCaptions}
                label="Generate Captions"
              />
              <Form.Check
                id="app-id-speaker"
                type="switch"
                checked={queryParams['idSpeaker']}
                onChange={toggleIdentifySpeaker}
                label="Identify Speakers"
              />
              <Form.Check
                id="app-speaker-async"
                type="switch"
                checked={queryParams['async']}
                onChange={toggleAsyncMode}
                label="Transcribe asynchronously"
              />
              <Form.Check
                id="app-speaker-async"
                type="switch"
                checked={queryParams['admin']}
                onChange={toggleAdminMode}
                label="Admin"
              />
              <label htmlFor="app-message-edit-type">Edit messages: &nbsp;</label>
              <ButtonGroup id="app-message-edit-type" size="sm">
                <ToggleButton
                  id="message-edit-type-new"
                  type="radio"
                  variant="outline-primary"
                  value="new"
                  onChange={(e) => changeMessageEditType(e.currentTarget.value)}
                  checked={queryParams['edit'] === 'new'}
                >
                  Create new
                </ToggleButton>
                <ToggleButton
                  id="message-edit-type-inline"
                  type="radio"
                  variant="outline-primary"
                  value="inline"
                  onChange={(e) => changeMessageEditType(e.currentTarget.value)}
                  checked={queryParams['edit'] === 'inline'}
                >
                  Inline
                </ToggleButton>
                <ToggleButton
                  id="participant-type-none"
                  type="radio"
                  variant="outline-primary"
                  value="none"
                  onChange={(e) => changeMessageEditType(e.currentTarget.value)}
                  checked={queryParams['edit'] === 'none'}
                >
                  Disabled
                </ToggleButton>
              </ButtonGroup>
            </fieldset>
          </Form>
        </div>
        {/* <div style={{ padding: '0.5em' }}>{renderUriBox(queryParams, "Default Room")}</div> */}
        <div className="mt-4 d-flex flex-wrap justify-content-center gap-3">
        {renderUriBox(
          genQueryParams(true, true, false, false, 'none', false, true, 'hardOfHearing', accuracyModifier, accuracyPrecision, targetWER),
          "Hard of Hearing"
        )}
        {renderUriBox(
          genQueryParams(true, false, true, false, 'none', false, true, 'hearing', accuracyModifier, accuracyPrecision, targetWER),
          "Hearing"
        )}
        {renderUriBox(
          genQueryParams(true, true, true, true, 'inline', true, true, 'admin', accuracyModifier, accuracyPrecision, targetWER),
          "Administrator"
        )}
      </div>
      </div>
    );
  }
  /**
   * Downloads the transcript for the id, uses the timestamp to generate the filename.
   * @param {*} id The id of the transcript to download.
   * @param {*} timestamp The timestamp to use for the filename.
   */
  function downloadTranscript(id, timestamp) {
    const ASRConverter = new ASRToCSV(startTime, timeDataInTranscript);
    fetch('/api/download?' + new URLSearchParams({ id: id }), {
      method: 'GET',
    })
      .then((response) => {
        response
          .json()
          .then((data) => {
            // When the transcript data is recieved, process it
            ASRConverter.ASRDataToCSV(data, timestamp, 'live');
          })
          .catch((error) => {
            console.error(error);
            // Notify user that error has occured when trying to download the transcript
            AppUtil.createNotification(
              'An error occurred while trying to download the transcripts. Please contact administrator.',
              AppConstants.notificationType.error
            );
          });
      })
      .catch((error) => {
        console.error(error);
        AppUtil.createNotification(
          'An error occurred while trying to download the transcripts. Please contact administrator.',
          AppConstants.notificationType.error
        );
      });
  }

  /**
   * Gets the HTML for the transcripts metadata.
   * @returns HTML for displaying the transcripts list.
   */
  function renderTranscriptsTable() {
    return (
      <Table bordered size="sm">
        <thead>
          <tr>
            <th>#</th>
            <th>Date</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {transcripts && transcripts.length > 0 ? (
            transcripts.map((tr, index) => (
              <tr key={index}>
                <td>{index + 1}</td>
                <td>
                  <Moment format="MMM DD YYYY, hh:mm:ss">{tr['timestamp']}</Moment>
                </td>
                <td>
                  <FontAwesomeIcon
                    title="Download"
                    className="chat-fa-icon"
                    icon={faDownload}
                    onClick={() => downloadTranscript(tr['id'], tr['timestamp'])}
                  />
                </td>
              </tr>
            ))
          ) : (
            <></>
          )}
        </tbody>
      </Table>
    );
  }
  function handleAccuracyChange(event) {
    setAccuracyModifier(event.target.value);
  }
  function handleAccuracyPrecisionChange(event) {
    setAccuracyPrecision(event.target.value);
  }
  function handleTargetWERChange(event) {
    setTargetWER(event === "" ? null : event);
  }


  /**
   * Gets the HTML for the options in the video mode.
   * @returns HTML for the help modal.
   */
  function renderOptionsHelp() {
    return (
      <>
        <div>
          The toggles can be used to create shareable links with varying permissions for users in
          the same room. The options are described below:
        </div>
        <Table bordered size="sm">
          <thead>
            <tr>
              <th>Option</th>
              <th>Description</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Show Captions</td>
              <td>Toggles the display of captions to the user.</td>
            </tr>
            <tr>
              <td>Generate Captions</td>
              <td>Toggles whether captions should be generated for the user.</td>
            </tr>
            <tr>
              <td>Identify Speakers</td>
              <td>
                <p>Toggles whether captions should uniquely identify the speakers.</p>
                <p>
                  If <b>enabled</b>, shows unique speaker names at the beginning of each caption. It
                  also right aligns a user's own captions in green speech bubbles, while the other
                  users' captions are left aligned in blue speech bubbles.
                </p>
                <p>
                  If <b>disabled</b>, no names are shown along with the captions, and all messages
                  are left aligned in blue speech bubbles.
                </p>
              </td>
            </tr>
            <tr>
              <td>Transcribe asynchronously</td>
              <td>
                <p>Toggles the mode of message delivery.</p>
                <p>
                  If <b>enabled</b>, the speech is transcribed and captions delivered to the all
                  other users in real-time. The application is always listening and continuously
                  transcribing the speech in this mode.
                </p>
                <p>
                  If <b>disabled</b>, the user clicks a button to begin transcription, then clicks
                  the "send" button to share the transcription to all participants.
                </p>
              </td>
            </tr>
            <tr>
              <td>Edit messages</td>
              <td>
                <p>
                  Changes the mode of editing messages in a room. If any option other than
                  "Disabled" is chosen, a user's own messages appear with an Edit ({' '}
                  <FontAwesomeIcon icon={faEdit} size="sm" /> ) icon, which when clicked, allows
                  messages to be edited. Edited messages can be resent by pressing "Enter" or
                  clicking the Send ( <FontAwesomeIcon icon={faPaperPlane} size="sm" /> ) icon.
                </p>
                <p>
                  Note that messages can be edited only after they are identified as a complete
                  utterance by the Google speech-to-text engine, and the icon appears only after a
                  message is considered complete.
                </p>
                <p>
                  <b>Create New</b> sends the edited message as an entirely new caption. Users
                  receive a notification indicating that they've received an edited message.
                </p>
                <p>
                  <b>Inline</b> changes the message in place. Users receive a notification
                  indicating that a message in the conversation has been edited.
                </p>
                <p>
                  <b>Disabled</b> turns off message editing.
                </p>
              </td>
            </tr>
          </tbody>
        </Table>
      </>
    );
  }

  /**
   * Function to render the form for sending a file to the API endpoint
   * @returns the rendered form
   */
  function renderSendFileToASR() {
    return (
      <Form>
        <Form.Group className="mb-3" controlId="formBasicTime">
          <Form.Label>Start Time</Form.Label>
          <br />
          <input type="date" onChange={handleStartDateInput}></input>
          <input type="time" onChange={handleStartTimeInput} step="2"></input>
        </Form.Group>
        <Form.Group className="mb-3" controlId="formBasicFile">
          <input type="file" id="fileSelect" onChange={handleFileSelect} />
          <br />
          <br />
          <Form.Check label="Include Time Data for Words" onChange={handleTimeDataCheckboxToggle} />
        </Form.Group>
        <Button onClick={sendFileToASR}>Submit</Button>
      </Form>
    );
  }

  return (
    <>
      <div className="text-center welcome" style={{ display: 'contents' }}>
        <h3>VoIP Chat Application</h3>
        <p className="lead">
          Simulation of Internet-protocol captioned telephone service (IP-CTS) research tool
        </p>
        <br />
        <span className="home-screen-buttons-container">
          <Dropdown onSelect={(eventKey, event) => createNewRoomId(eventKey)}>
            <Dropdown.Toggle variant="success" id="dropdown-basic">
              Generate New Room Token
            </Dropdown.Toggle>
            <Dropdown.Menu>
              <Dropdown.Item eventKey="audio">Captioned Phone</Dropdown.Item>
              <Dropdown.Item eventKey="video">Video Chat</Dropdown.Item>
              <Dropdown.Item eventKey="controlledRelease">Controlled Release</Dropdown.Item>
              <Dropdown.Item eventKey="autoReleaseWithoutEdit">
                Automatic Release Without Edit
              </Dropdown.Item>
              <Dropdown.Item eventKey="autoReleaseWithEdit">
                Automatic Release With Edit
              </Dropdown.Item>
              <Dropdown.Item eventKey="accuracyManipulationTest">
                Accuracy Manipulation Test
              </Dropdown.Item>
            </Dropdown.Menu>
          </Dropdown>
          <Button variant="secondary" onClick={downloadTranscripts}>
            Download Transcripts
          </Button>
          <Button variant="secondary" onClick={openSendFileModal}>
            Upload Recording
          </Button>
        </span>
        {/* <button className="btn btn-success btn-lg" onClick={create}>Generate New Room Token</button> */}
        <div hidden={!roomId} style={{ marginTop: '1em' }}>
          <p className="lead">
            Use the options below to create shareable tokens with altered room permissions.&nbsp;
            <FontAwesomeIcon
              className="chat-fa-icon"
              title="Options help"
              icon={faQuestionCircle}
              onClick={() => setShowOptionsHelp(!showOptionsHelp)}
            />
          </p>
          <p className="lead">
            Use the copy button below ( <FontAwesomeIcon icon={faCopy} size="sm" /> ) to copy the
            link to be shared with participants.
          </p>
          {!!queryParams['video'] ? renderVideoOptions() : renderCaptionPhoneOptions()}
        </div>
      </div>

      <Modal show={showTranscripts} onHide={handleModalClose}>
        <Modal.Header closeButton>
          <Modal.Title>Download Transcripts</Modal.Title>
        </Modal.Header>
        <Modal.Body style={{ maxHeight: '50vh', overflowY: 'scroll' }}>
          {renderTranscriptsTable()}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={handleModalClose}>
            Close
          </Button>
        </Modal.Footer>
      </Modal>

      <Modal show={showOptionsHelp} onHide={handleHelpModalClose}>
        <Modal.Header closeButton>
          <Modal.Title>Room Options</Modal.Title>
        </Modal.Header>
        <Modal.Body style={{ maxHeight: '50vh', overflowY: 'scroll' }}>
          {renderOptionsHelp()}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={handleHelpModalClose}>
            Close
          </Button>
        </Modal.Footer>
      </Modal>

      <Modal show={showSendFileToASR} onHide={handleSendFileModalClose}>
        <Modal.Header closeButton>
          <Modal.Title>Upload recording</Modal.Title>
        </Modal.Header>
        <Modal.Body> {renderSendFileToASR()}</Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={handleSendFileModalClose}>
            Close
          </Button>
        </Modal.Footer>
      </Modal>
      <Modal show={showAccuracyPopup} onHide={() => setShowAccuracyPopup(false)}>
        <Modal.Header closeButton>
          <Modal.Title>Accuracy Manipulation Test</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form>
            <Form.Group controlId="accuracyModifier">
              <Form.Label>Enter Accuracy Modifier:</Form.Label>
              <Form.Control
                type="number"
                value={accuracyModifier}
                onChange={handleAccuracyChange}
              />
              <Form.Label>Enter Accuracy Modifier Precision:</Form.Label>
              <Form.Control
                type="number"
                value={accuracyPrecision}
                onChange={handleAccuracyPrecisionChange}
              />
              <Form.Label style={{paddingRight: 10, paddingTop: 20}}>Select Target Word Error Rate:</Form.Label>
              <select id="target-WER" value={targetWER} onChange={handleTargetWERChange}>
                <option value=""> None </option>
                <option value="0.05"> 5% </option>
                <option value="0.1"> 10% </option>
                <option value="0.15"> 15% </option>
              </select>
            </Form.Group>
          </Form>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowAccuracyPopup(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              setQueryParams(
                genQueryParams(
                  true,
                  true,
                  true,
                  true,
                  'inline',
                  false,
                  true,
                  'hearing',
                  accuracyModifier,
                  accuracyPrecision,
                  targetWER,
                )
              );
              setShowAccuracyPopup(false);
            }}
          >
            Apply
          </Button>
        </Modal.Footer>
      </Modal>
    </>
  );
};

export default CreateRoom;
