/** An address is the thing itself here, so it's written big enough to read out. Copying it by hand gives it plain. */
export const BigAddress = ({ of }: { of: string }) => (
  <p
    className="wl-address"
    onCopy={(e) => {
      e.preventDefault()
      e.clipboardData.setData('text/plain', of)
    }}
  >
    <span aria-hidden="true">
      {of.match(/.{1,4}/g)?.map((four, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: an address never changes places
        <span key={i}>{four}</span>
      ))}
    </span>
    <span className="sr-only select-none">{of}</span>
  </p>
)
