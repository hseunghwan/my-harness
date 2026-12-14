import unittest
from workflow import prepare, outcome, decode_body

class WorkflowTests(unittest.TestCase):
    def sample(self):
        return {'user_id':'owner','calls':[{'item_id':'boiYH','run_id':'old','server_call_id':'old','client_state':{'element_state':{'scope:boiVf':{'value':'old','value_that_is_valid':'old'},'scope:boiUw':{'value':1,'value_that_is_valid':1},'scope:boiUx':{'value':2,'value_that_is_valid':2}}}}]}
    def test_changes_both_values_without_mutating_template(self):
        template=self.sample()
        new=prepare(template,'experience',{'boiVf':'새 경험','boiUw':100,'boiUx':200},'owner')
        self.assertEqual(new['calls'][0]['client_state']['element_state']['scope:boiVf'],{'value':'새 경험','value_that_is_valid':'새 경험'})
        self.assertEqual(template['calls'][0]['run_id'],'old')
        self.assertNotEqual(new['calls'][0]['run_id'],'old')
    def test_rejects_bad_scope_unknown_fields_and_invalid_data(self):
        for kind,values,owner in [('experience',{'unknown':1},'owner'),('company',{'boiVf':'x'},'owner'),('experience',{'boiVf':'x'},'other'),('experience',{'boiVf':'x'*150},'owner'),('experience',{'boiVf':'x','boiUw':200,'boiUx':100},'owner')]:
            with self.assertRaises(ValueError): prepare(self.sample(),kind,values,owner)
    def test_company_custom_state_and_unknown_size(self):
        t={'user_id':'owner','calls':[{'item_id':'brMmW','client_state':{'element_state':{k:{} for k in ('scope:brMZz','scope:brMbS','scope:brMbX','scope:brMaD','scope:brMnj','scope:brMaz','scope:brMao','scope:brMad')}}}]}
        values={'brMaz':'','brMao':'','brMad':'','brMZz':'회사','brMbS':'기존 조사','brMbX':'출처','brMaD':None,'brMnj':{'custom._____':'프론트엔드 개발자','custom._____1':'IT'}}
        b=prepare(t,'company',values,'owner')
        self.assertEqual(b['calls'][0]['client_state']['element_state']['scope:brMnj'],values['brMnj'])
        self.assertIsNone(b['calls'][0]['client_state']['element_state']['scope:brMaD']['value'])
        missing=dict(values);missing.pop('brMaD')
        with self.assertRaises(ValueError):prepare(t,'company',missing,'owner')
        missing=dict(values);missing.pop('brMaz')
        with self.assertRaises(ValueError):prepare(t,'company',missing,'owner')
        values['brMnj']={'other':'oops'}
        with self.assertRaises(ValueError):prepare(t,'company',values,'owner')

    def test_tracker_unknown_deadline_does_not_inherit_capture(self):
        keys=('biTAh0','biTAr0','biTAb0','bojfL','biTAy0','bojep','brPnr')
        t={'user_id':'owner','calls':[{'item_id':'biURt6','client_state':{'element_state':{'scope:'+k:{'value':'old'} for k in keys}}}]}
        v=dict.fromkeys(keys,'');v.update(biTAh0='메이사',biTAy0=None,brPnr='https://example.com/job')
        b=prepare(t,'portfolio',v,'owner')
        self.assertIsNone(b['calls'][0]['client_state']['element_state']['scope:biTAy0']['value'])
        v['biTAy0']=float('nan')
        with self.assertRaises(ValueError):prepare(t,'portfolio',v,'owner')
        v['biTAy0']=None;v['brPnr']='javascript:bad'
        with self.assertRaises(ValueError):prepare(t,'portfolio',v,'owner')

    def test_escaped_bubble_response(self):
        import json
        expected={'run':{'outcome':'success'}}
        self.assertEqual(decode_body(json.dumps(expected)),expected)
        self.assertEqual(decode_body(json.dumps(json.dumps(expected))[1:-1]),expected)
    def test_http_200_is_not_enough_and_no_create_is_not_success(self):
        with self.assertRaises(ValueError): outcome({'run':{'outcome':'error'}},{'server_call_id':'run','run_id':'different'},'boilL')
        with self.assertRaises(ValueError): outcome({'run':{'outcome':'success','step_results':{}}},{'server_call_id':'run','run_id':'different'},'boilL')
        self.assertEqual(outcome({'run':{'outcome':'success','step_results':{'boilL':{'return_value':'scope__LOOKUP__123x456'}}}},{'server_call_id':'run','run_id':'different'},'boilL'),'123x456')

if __name__=='__main__': unittest.main()
