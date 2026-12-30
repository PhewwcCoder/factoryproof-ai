import { File, FileCode, FileSpreadsheet, FileText, FileType, Table2, type LucideProps } from 'lucide-react';

function PdfIcon(props: LucideProps) {
  return (
    <File {...props}>
      <path strokeWidth="1.5" d="M7 18c2 1 6-9 4-9-2 0 2 9 6 7 2-3-11-1-10 2Z" />
    </File>
  );
}

export const fileFormats = [
  { label: 'PDF', extensions: ['pdf'], Icon: PdfIcon },
  { label: 'XLSX', extensions: ['xlsx'], Icon: FileSpreadsheet },
  { label: 'CSV', extensions: ['csv'], Icon: Table2 },
  { label: 'Markdown', extensions: ['md', 'markdown'], Icon: FileCode },
  { label: 'TXT', extensions: ['txt'], Icon: FileType },
];

export const uploadAccept = fileFormats.flatMap(({ extensions }) => extensions.map((ext) => '.' + ext)).join(',');

export function DocumentName({ name }: { name: string }) {
  const dot = name.lastIndexOf('.');
  const suffix = dot > 0 ? name.slice(dot) : '';
  const extension = suffix.slice(1).toLowerCase();
  const Icon = fileFormats.find((format) => format.extensions.includes(extension))?.Icon ?? FileText;
  return (
    <>
      <Icon className="file-icon" size={20} aria-hidden="true" />
      <strong>
        <span>{suffix ? name.slice(0, dot) : name}</span>
        {suffix}
      </strong>
    </>
  );
}
