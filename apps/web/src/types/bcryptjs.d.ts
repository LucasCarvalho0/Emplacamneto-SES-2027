declare module 'bcryptjs' {
  const bcrypt: {
    compare(value: string, hash: string): Promise<boolean>;
    hash(value: string, rounds: number): Promise<string>;
    hashSync(value: string, rounds: number): string;
  };

  export default bcrypt;
}
