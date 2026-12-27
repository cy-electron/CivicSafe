export default function SpamTrap() {
  return (
    <div hidden aria-hidden="true">
      <label>
        Leave empty
        <input type="text" autoComplete="off" tabIndex={-1} name="website" />
      </label>
    </div>
  );
}
