import React, { useEffect, useRef, useState } from 'react';

function extitRoom() {
  // Set the flag in sessionStorage to indicate that the user has joined
  localStorage.removeItem('roomData');
}
function ExitRoom() {
  extitRoom();
  return (
    <div
      style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', margin: '20px' }}
    >
      <h1>Thank you for participating.</h1>
    </div>
  );
}
export default ExitRoom;
