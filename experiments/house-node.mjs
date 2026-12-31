// A disposable simulation node. Only the local room id, furniture state,
// gravity and player actions cross this IPC boundary.
const awake = new Map();

process.on('message', ({ ticket, home, action, snapshot }) => {
  if (action === 'wake') awake.set(home, snapshot);
  const room = awake.get(home);
  if (!room) return process.send({ ticket, error: 'ASLEEP' });
  let height = 0;
  switch (action) {
    case 'sleep': awake.delete(home); break;
    case 'wake':
    case 'look': break;
    case 'lamp': room.lit = !room.lit; break;
    case 'jump': {
      // Integer steps, common launch speed, local gravity and a floor.
      let y = 0;
      for (let speed = 6; y > 0 || speed > 0; speed -= room.gravity) {
        y = Math.max(0, y + speed);
        height = Math.max(height, y);
      }
      break;
    }
    default: return process.send({ ticket, error: 'UNKNOWN_ACTION' });
  }
  process.send({ ticket, lit: room.lit, height });
});
