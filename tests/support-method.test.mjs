import test from "node:test";
import assert from "node:assert/strict";
import {resolveSupportMethodId} from "../src/lib/support/resolve-method.ts";
const bankA={id:"0b1fd9a9-ee1d-4ac4-8f98-18694ece98d0"};
const bankB={id:"34b57a5c-7281-4124-b7ca-f4bb65ee56d1"};

test("single enabled method is resolved when hidden input is missing",()=>{
  assert.equal(resolveSupportMethodId([bankA],null),bankA.id);
  assert.equal(resolveSupportMethodId([bankA],""),bankA.id);
  assert.equal(resolveSupportMethodId([bankA],"stale"),bankA.id);
});
test("multiple methods require an exact enabled choice",()=>{
  assert.equal(resolveSupportMethodId([bankA,bankB],bankB.id),bankB.id);
  assert.equal(resolveSupportMethodId([bankA,bankB],null),null);
  assert.equal(resolveSupportMethodId([bankA,bankB],"invalid"),null);
});
test("no available method and invalid IDs fail closed",()=>{
  assert.equal(resolveSupportMethodId([],bankA.id),null);
  assert.equal(resolveSupportMethodId([{id:"not-a-uuid"}],"not-a-uuid"),null);
  assert.equal(resolveSupportMethodId(null,bankA.id),null);
});
