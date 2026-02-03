import React, { useEffect, useRef, useState } from 'react';

function alreadyJoined() {
  return (
    <div
      style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', margin: '20px' }}
    >
      <h1>
        Looks like you already joined this room once, Please close the current browser session and
        Try again on a new browser with this link or contact the Administrator.
      </h1>
    </div>
  );
}
export default alreadyJoined;
