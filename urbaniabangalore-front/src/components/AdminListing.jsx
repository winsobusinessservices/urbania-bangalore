import { useParams } from "react-router-dom";

export function AdminListing() {
  const { section = "settings" } = useParams();
  return (
    <section>
      <div className="flex justify-between items-end mb-[30px]">
        <div>
          <h1 className="text-[24px] mb-[5px]">
            {section[0].toUpperCase() + section.slice(1)}
          </h1>
          <p className="m-0 text-[#67716c] text-[13px]">
            Add, edit or remove website content.
          </p>
        </div>
        <button className="bg-[#10231e] border border-[#10231e] text-white px-[18px] py-[14px] inline-flex items-center gap-[10px] text-[13px] font-medium cursor-pointer">
          + Add new
        </button>
      </div>
      <div className="bg-white p-[23px] overflow-auto max-md:p-[16px]">
        <table>
          <thead>
            <tr>
              {["CONTENT", "STATUS", "ACTION"].map((h) => (
                <th
                  key={h}
                  className="font-['DM_Mono',monospace] text-[10px] tracking-[1px] text-[#919991] py-[15px] border-b border-[#d8d5cc]"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {["Website content", "Media library", "Display settings"].map(
              (x) => (
                <tr key={x}>
                  <td className="text-[12px] py-[16px] border-b border-[#eee]">
                    <b>{x}</b>
                  </td>
                  <td className="text-[12px] py-[16px] border-b border-[#eee]">
                    <span className="px-[8px] py-[5px] rounded-xl text-[10px] bg-[#e4f1e8] text-[#318154]">
                      Published
                    </span>
                  </td>
                  <td className="text-[12px] py-[16px] border-b border-[#eee]">
                    Edit
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
