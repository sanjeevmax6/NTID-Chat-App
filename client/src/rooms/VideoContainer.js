import React, { useEffect, useRef, useState } from 'react';
import { Col } from 'react-bootstrap';

const VideoContainer = ({ peers, notifyUser, Video, hiddenUsers }) => {
  const videos = peers.map((peer, index) => {
    return (
      <Video
        key={'video-' + index}
        show={!hiddenUsers.includes(peer.config.peerId)}
        peer={peer}
        onActionSelect={(eventKey) => notifyUser(eventKey, index)}
      />
    );
  });
  return videos;
};

export default VideoContainer;
