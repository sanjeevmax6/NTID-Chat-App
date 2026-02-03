import { useReactMediaRecorder } from 'react-media-recorder';
import React, { useState } from 'react';
import { saveAs } from 'file-saver';
import styled from 'styled-components';
import { Button } from 'react-bootstrap';
import Dropdown from 'react-bootstrap/Dropdown';
const buttonStyle = {
  margin: '2px',
};

const RecordView = () => {
  const [blob, setBlob] = useState([]);
  const { status, startRecording, stopRecording, mediaBlobUrl } = useReactMediaRecorder({
    screen: true,
  });

  async function download(mediaBlobUrl) {
    if (mediaBlobUrl && mediaBlobUrl != blob) {
      setBlob(mediaBlobUrl);
      saveAs(mediaBlobUrl, 'audio.mp3');
      saveAs(mediaBlobUrl, 'video.mp4');
    }
  }

  return (
    <Dropdown>
      <Dropdown.Toggle variant="success" id="dropdown-basic">
        Record
      </Dropdown.Toggle>

      <Dropdown.Menu>
        <Dropdown.Item onClick={startRecording}>Start Recording</Dropdown.Item>
        <Dropdown.Item onClick={stopRecording}>Stop Recording</Dropdown.Item>
        {mediaBlobUrl && status && status === 'stopped' && (
          <Dropdown.Item onClick={() => download(mediaBlobUrl)}>download</Dropdown.Item>
        )}
      </Dropdown.Menu>
    </Dropdown>
  );
};

export default RecordView;
