/**
 * Headers and query parameters are name/value pairs, so they are a table — a
 * real one, with row headers, in the order they were received.
 */
export function KeyValueTable({
  caption,
  nameLabel,
  entries,
}: {
  caption: string;
  nameLabel: string;
  entries: Array<[string, string]>;
}) {
  return (
    <table className="mono w-full table-fixed border-collapse text-xs">
      <caption className="sr-only">{caption}</caption>
      <thead className="sr-only">
        <tr>
          <th scope="col">{nameLabel}</th>
          <th scope="col">Value</th>
        </tr>
      </thead>
      <tbody>
        {entries.map(([name, value]) => (
          <tr key={name} className="border-b border-border last:border-b-0">
            <th
              scope="row"
              className="w-[38%] break-words py-2 pl-4 pr-3 text-left align-top font-normal text-muted-foreground sm:w-56 sm:pl-5"
            >
              {name}
            </th>
            <td className="break-words py-2 pl-0 pr-4 align-top text-foreground [overflow-wrap:anywhere] sm:pr-5">
              {value}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
