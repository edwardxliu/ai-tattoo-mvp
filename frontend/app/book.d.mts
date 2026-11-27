export type Field = "narrative" | "styles" | "placement";
export type Book = {page: "question" | "review"; index: number; editing: boolean; answers: Record<Field,string>};
export const chapters: {id: Field; label:string; title:string; hint:string; choices:string[]; placeholder:string}[];
export function begin(): Book;
export function advance(book: Book, value: string): Book;
export function edit(book: Book, index: number): Book;
export function cancelEdit(book: Book): Book;
